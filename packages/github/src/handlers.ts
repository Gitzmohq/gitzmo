import { createId } from "@gitzmo/core";
import { forOrg, withOrgRls } from "@gitzmo/db";
import {
  githubInstallation,
  jobQueue,
  pullRequest,
  repo,
  repoReviewSettings,
} from "@gitzmo/db/schema";
import { enqueueJob, enqueueJobDeduped } from "@gitzmo/jobs";
import { and, eq, isNull } from "drizzle-orm";
import { githubAppSlug } from "./bot";
import { isBotCommentAuthor, parseReviewMention } from "./mention";
import { insertReviewRunJob } from "./review-enqueue";
import { settingsFromRow, shouldReviewPullRequest } from "./review-settings";
import {
  upsertCheckRun,
  upsertGitCommit,
  upsertGithubComment,
  upsertInstallation,
  upsertPullRequest,
  upsertPullRequestReview,
  upsertRepo,
  upsertWorkflowRun,
} from "./upserts";

type HandlerContext = {
  db: any;
  enqueueSyncRepo?: (orgId: string, repoId: string) => Promise<void>;
  /** GitHub App slug for @mention re-review (defaults to gitzmo-bot). */
  appSlug?: string;
};

function asDate(value: string | null | undefined) {
  return value ? new Date(value) : null;
}

function labelsJsonFromPayload(labels: unknown): string | undefined {
  if (!Array.isArray(labels)) return undefined;
  const names = labels
    .map((label) => {
      if (typeof label === "string") return label;
      if (label && typeof label === "object" && "name" in label) {
        return String((label as { name?: unknown }).name ?? "");
      }
      return "";
    })
    .filter(Boolean);
  return JSON.stringify(names);
}

async function enqueueAnalyticsRollup(
  tx: any,
  input: { orgId: string; repoId: string; pullRequestId?: string },
) {
  try {
    await enqueueJob(tx, {
      name: "analytics.rollup",
      orgId: input.orgId,
      payload: {
        orgId: input.orgId,
        repoId: input.repoId,
        ...(input.pullRequestId ? { pullRequestId: input.pullRequestId } : {}),
      },
    });
  } catch {
    // Soft-fail so webhook ingest still succeeds if analytics is unavailable.
  }
}

async function enqueueCodeIndex(
  tx: any,
  input: {
    orgId: string;
    repoId: string;
    commitSha?: string;
    trigger?: "manual" | "push" | "sync";
  },
) {
  try {
    await enqueueJobDeduped(tx, {
      name: "code.index",
      orgId: input.orgId,
      payload: {
        orgId: input.orgId,
        repoId: input.repoId,
        ...(input.commitSha ? { commitSha: input.commitSha } : {}),
        trigger: input.trigger ?? "push",
      },
    });
  } catch {
    // Soft-fail when code-index feature jobs are unavailable.
  }
}

async function enqueueCodeImpact(
  tx: any,
  input: {
    orgId: string;
    repoId: string;
    pullNumber: number;
    headSha: string;
    baseSha?: string;
    pullRequestId?: string;
  },
) {
  try {
    await enqueueJobDeduped(tx, {
      name: "code.impact",
      orgId: input.orgId,
      dedupeField: "headSha",
      payload: {
        orgId: input.orgId,
        repoId: input.repoId,
        pullNumber: input.pullNumber,
        headSha: input.headSha,
        ...(input.baseSha ? { baseSha: input.baseSha } : {}),
        ...(input.pullRequestId ? { pullRequestId: input.pullRequestId } : {}),
      },
    });
  } catch {
    // Soft-fail when impact feature jobs are unavailable.
  }
}

async function findInstallation(db: any, installationId: string | number | undefined | null) {
  if (installationId == null) return null;
  const rows = await db
    .select()
    .from(githubInstallation)
    .where(
      and(
        eq(githubInstallation.installationId, String(installationId)),
        isNull(githubInstallation.uninstalledAt),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function findRepoByGithubId(db: any, orgId: string, githubId: string) {
  const rows = await db
    .select()
    .from(repo)
    .where(and(forOrg(repo, orgId), eq(repo.githubId, githubId)))
    .limit(1);
  return rows[0] ?? null;
}

async function findRepoByFullName(db: any, orgId: string, fullName: string) {
  const rows = await db
    .select()
    .from(repo)
    .where(and(forOrg(repo, orgId), eq(repo.fullName, fullName)))
    .limit(1);
  return rows[0] ?? null;
}

export async function enqueueRepoSync(db: any, orgId: string, repoId: string) {
  await db.insert(jobQueue).values({
    id: createId("job"),
    orgId,
    name: "sync.repo",
    payload: JSON.stringify({ orgId, repoId }),
    status: "queued",
    attempts: 0,
    runAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

export async function handleGithubWebhookEvent(
  ctx: HandlerContext,
  input: { event: string; action?: string | null; payload: any },
) {
  const { event, payload } = input;
  const action = input.action ?? payload?.action ?? null;
  const installationGithubId = payload?.installation?.id;

  if (event === "installation") {
    return handleInstallation(ctx, action, payload);
  }

  const installation = await findInstallation(ctx.db, installationGithubId);
  if (!installation) {
    return { ok: true, ignored: true as const };
  }

  return withOrgRls(ctx.db, installation.orgId, async (tx) => {
    switch (event) {
      case "installation_repositories":
        return handleInstallationRepositories(tx, installation, payload, ctx);
      case "repository":
        return handleRepository(tx, installation, action, payload);
      case "pull_request":
        return handlePullRequest(tx, installation, action, payload);
      case "pull_request_review":
        return handlePullRequestReview(tx, installation, payload);
      case "pull_request_review_comment":
        return handleReviewComment(tx, installation, payload);
      case "issue_comment":
        return handleIssueComment(tx, installation, payload, ctx);
      case "push":
        return handlePush(tx, installation, payload);
      case "check_run":
        return handleCheckRun(tx, installation, payload);
      case "check_suite":
        return { ok: true, skipped: "check_suite" as const };
      case "workflow_run":
        return handleWorkflowRun(tx, installation, payload);
      default:
        return { ok: true, ignored: true as const };
    }
  });
}

async function handleInstallation(ctx: HandlerContext, action: string | null, payload: any) {
  const installationId = String(payload.installation?.id ?? "");
  if (!installationId) return { ok: false, error: "missing installation id" };

  const existing = await findInstallation(ctx.db, installationId);
  if (!existing) {
    return { ok: true, ignored: true as const };
  }

  return withOrgRls(ctx.db, existing.orgId, async (tx) => {
    if (action === "deleted") {
      await tx
        .update(githubInstallation)
        .set({ uninstalledAt: new Date(), updatedAt: new Date(), encryptedToken: null })
        .where(eq(githubInstallation.id, existing.id));
      return { ok: true };
    }
    if (action === "suspend") {
      await tx
        .update(githubInstallation)
        .set({ suspendedAt: new Date(), updatedAt: new Date() })
        .where(eq(githubInstallation.id, existing.id));
      return { ok: true };
    }
    if (action === "unsuspend") {
      await tx
        .update(githubInstallation)
        .set({ suspendedAt: null, updatedAt: new Date() })
        .where(eq(githubInstallation.id, existing.id));
      return { ok: true };
    }
    if (action === "created" || action === "new_permissions_accepted") {
      await upsertInstallation(tx, {
        orgId: existing.orgId,
        installationId,
        accountLogin: payload.installation?.account?.login ?? existing.accountLogin,
        accountType: payload.installation?.account?.type ?? existing.accountType,
        accountId: payload.installation?.account?.id
          ? String(payload.installation.account.id)
          : existing.accountId,
        repositorySelection: payload.installation?.repository_selection,
        permissions: payload.installation?.permissions
          ? JSON.stringify(payload.installation.permissions)
          : existing.permissions,
        suspendedAt: null,
        uninstalledAt: null,
      });
      return { ok: true };
    }
    return { ok: true };
  });
}

async function handleInstallationRepositories(
  tx: any,
  installation: { id: string; orgId: string },
  payload: any,
  ctx: HandlerContext,
) {
  for (const item of payload.repositories_added ?? []) {
    const repoId = await upsertRepo(tx, {
      orgId: installation.orgId,
      installationRowId: installation.id,
      githubId: String(item.id),
      fullName: item.full_name,
      name: item.name,
      private: Boolean(item.private),
      defaultBranch: item.default_branch ?? "main",
      htmlUrl: item.html_url ?? `https://github.com/${item.full_name}`,
      enabled: true,
    });
    if (ctx.enqueueSyncRepo) {
      await ctx.enqueueSyncRepo(installation.orgId, repoId);
    } else {
      await enqueueRepoSync(tx, installation.orgId, repoId);
    }
  }

  for (const item of payload.repositories_removed ?? []) {
    const existing = await findRepoByGithubId(tx, installation.orgId, String(item.id));
    if (existing) {
      await tx
        .update(repo)
        .set({ enabled: false, updatedAt: new Date() })
        .where(eq(repo.id, existing.id));
    }
  }

  return { ok: true };
}

async function handleRepository(
  tx: any,
  installation: { id: string; orgId: string },
  action: string | null,
  payload: any,
) {
  const repository = payload.repository;
  if (!repository) return { ok: true };
  if (action === "deleted" || action === "archived") {
    const existing = await findRepoByGithubId(tx, installation.orgId, String(repository.id));
    if (existing) {
      await tx
        .update(repo)
        .set({ enabled: false, updatedAt: new Date() })
        .where(eq(repo.id, existing.id));
    }
    return { ok: true };
  }
  await upsertRepo(tx, {
    orgId: installation.orgId,
    installationRowId: installation.id,
    githubId: String(repository.id),
    fullName: repository.full_name,
    name: repository.name,
    private: Boolean(repository.private),
    defaultBranch: repository.default_branch ?? "main",
    htmlUrl: repository.html_url,
  });
  return { ok: true };
}

async function handlePullRequest(
  tx: any,
  installation: { id: string; orgId: string },
  action: string | null,
  payload: any,
) {
  const repository = payload.repository;
  const pr = payload.pull_request;
  if (!repository || !pr) return { ok: true };
  const repoId = await upsertRepo(tx, {
    orgId: installation.orgId,
    installationRowId: installation.id,
    githubId: String(repository.id),
    fullName: repository.full_name,
    name: repository.name,
    private: Boolean(repository.private),
    defaultBranch: repository.default_branch ?? "main",
    htmlUrl: repository.html_url,
  });
  const pullRequestId = await upsertPullRequest(tx, {
    orgId: installation.orgId,
    repoId,
    githubId: String(pr.id),
    number: pr.number,
    title: pr.title,
    state: pr.merged_at ? "merged" : pr.state,
    draft: Boolean(pr.draft),
    authorLogin: pr.user?.login ?? null,
    authorIsBot: pr.user?.type === "Bot" || Boolean(pr.user?.login?.endsWith("[bot]")),
    authorAvatarUrl: pr.user?.avatar_url ?? null,
    additions: typeof pr.additions === "number" ? pr.additions : undefined,
    deletions: typeof pr.deletions === "number" ? pr.deletions : undefined,
    labelsJson: labelsJsonFromPayload(pr.labels),
    headSha: pr.head?.sha ?? null,
    baseRef: pr.base?.ref ?? null,
    headRef: pr.head?.ref ?? null,
    htmlUrl: pr.html_url ?? null,
    checksStatus: "unknown",
    githubCreatedAt: asDate(pr.created_at),
    githubUpdatedAt: asDate(pr.updated_at),
    mergedAt: asDate(pr.merged_at),
    closedAt: asDate(pr.closed_at),
  });
  await enqueueAnalyticsRollup(tx, {
    orgId: installation.orgId,
    repoId,
    pullRequestId,
  });

  const repoRows = await tx
    .select()
    .from(repo)
    .where(and(forOrg(repo, installation.orgId), eq(repo.id, repoId)))
    .limit(1);
  const repoRow = repoRows[0];
  const settingRows = await tx
    .select()
    .from(repoReviewSettings)
    .where(
      and(forOrg(repoReviewSettings, installation.orgId), eq(repoReviewSettings.repoId, repoId)),
    )
    .limit(1);
  const settings = settingsFromRow(settingRows[0] ?? null);
  const headSha = pr.head?.sha ? String(pr.head.sha) : null;
  const baseSha = pr.base?.sha ? String(pr.base.sha) : undefined;
  if (headSha) {
    await enqueueCodeImpact(tx, {
      orgId: installation.orgId,
      repoId,
      pullNumber: pr.number,
      headSha,
      baseSha,
      pullRequestId,
    });
  }
  if (
    headSha &&
    repoRow &&
    shouldReviewPullRequest({
      action,
      draft: Boolean(pr.draft),
      settings,
      repoEnabled: repoRow.enabled,
    })
  ) {
    await insertReviewRunJob(tx, {
      orgId: installation.orgId,
      repoId,
      pullNumber: pr.number,
      headSha,
      trigger: "webhook",
    });
  }

  return { ok: true };
}

async function handlePullRequestReview(
  tx: any,
  installation: { id: string; orgId: string },
  payload: any,
) {
  const repository = payload.repository;
  const pr = payload.pull_request;
  const review = payload.review;
  if (!repository || !pr || !review) return { ok: true };
  const repoRow = await findRepoByGithubId(tx, installation.orgId, String(repository.id));
  if (!repoRow) return { ok: true };
  const prId = await upsertPullRequest(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    githubId: String(pr.id),
    number: pr.number,
    title: pr.title ?? `#${pr.number}`,
    state: pr.state ?? "open",
    draft: Boolean(pr.draft),
    authorLogin: pr.user?.login ?? null,
    htmlUrl: pr.html_url ?? null,
    githubUpdatedAt: asDate(pr.updated_at),
  });
  await upsertPullRequestReview(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    pullRequestId: prId,
    githubId: String(review.id),
    state: review.state,
    authorLogin: review.user?.login ?? null,
    submittedAt: asDate(review.submitted_at),
    htmlUrl: review.html_url ?? null,
  });
  await enqueueAnalyticsRollup(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    pullRequestId: prId,
  });
  return { ok: true };
}

async function handleReviewComment(
  tx: any,
  installation: { id: string; orgId: string },
  payload: any,
) {
  const repository = payload.repository;
  const pr = payload.pull_request;
  const comment = payload.comment;
  if (!repository || !comment) return { ok: true };
  const repoRow = await findRepoByGithubId(tx, installation.orgId, String(repository.id));
  if (!repoRow) return { ok: true };
  let pullRequestId: string | null = null;
  if (pr) {
    pullRequestId = await upsertPullRequest(tx, {
      orgId: installation.orgId,
      repoId: repoRow.id,
      githubId: String(pr.id),
      number: pr.number,
      title: pr.title ?? `#${pr.number}`,
      state: pr.state ?? "open",
    });
  }
  await upsertGithubComment(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    pullRequestId,
    githubId: String(comment.id),
    kind: "review_comment",
    authorLogin: comment.user?.login ?? null,
    path: comment.path ?? null,
    line: comment.line ?? null,
    githubCreatedAt: asDate(comment.created_at),
    githubUpdatedAt: asDate(comment.updated_at),
    htmlUrl: comment.html_url ?? null,
  });
  return { ok: true };
}

async function handleIssueComment(
  tx: any,
  installation: { id: string; orgId: string },
  payload: any,
  ctx: HandlerContext,
) {
  const repository = payload.repository;
  const issue = payload.issue;
  const comment = payload.comment;
  const action = payload.action ?? null;
  if (!repository || !comment || !issue?.pull_request) return { ok: true };
  const repoRow = await findRepoByGithubId(tx, installation.orgId, String(repository.id));
  if (!repoRow) return { ok: true };

  let pullRequestId: string | null = null;
  const prNumber = issue.number as number;
  const prRows = await tx
    .select()
    .from(pullRequest)
    .where(and(eq(pullRequest.repoId, repoRow.id), eq(pullRequest.number, prNumber)))
    .limit(1);
  pullRequestId = prRows[0]?.id ?? null;

  await upsertGithubComment(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    pullRequestId,
    githubId: String(comment.id),
    kind: "issue_comment",
    authorLogin: comment.user?.login ?? null,
    githubCreatedAt: asDate(comment.created_at),
    githubUpdatedAt: asDate(comment.updated_at),
    htmlUrl: comment.html_url ?? null,
  });

  if (action === "created" && !isBotCommentAuthor(comment.user)) {
    const slug = githubAppSlug({ appSlug: ctx.appSlug });
    const mention = parseReviewMention(comment.body, slug);
    if (mention.matched && repoRow.enabled) {
      const settingRows = await tx
        .select()
        .from(repoReviewSettings)
        .where(
          and(
            forOrg(repoReviewSettings, installation.orgId),
            eq(repoReviewSettings.repoId, repoRow.id),
          ),
        )
        .limit(1);
      const settings = settingsFromRow(settingRows[0] ?? null);
      const headSha = prRows[0]?.headSha;
      if (settings.enabled && headSha) {
        await insertReviewRunJob(tx, {
          orgId: installation.orgId,
          repoId: repoRow.id,
          pullNumber: prNumber,
          headSha,
          trigger: "mention",
        });
      }
    }
  }

  return { ok: true };
}

async function handlePush(tx: any, installation: { id: string; orgId: string }, payload: any) {
  const repository = payload.repository;
  if (!repository) return { ok: true };
  const repoId = await upsertRepo(tx, {
    orgId: installation.orgId,
    installationRowId: installation.id,
    githubId: String(repository.id),
    fullName: repository.full_name,
    name: repository.name,
    private: Boolean(repository.private),
    defaultBranch: repository.default_branch ?? "main",
    htmlUrl: repository.html_url,
  });
  for (const commit of payload.commits ?? []) {
    await upsertGitCommit(tx, {
      orgId: installation.orgId,
      repoId,
      sha: commit.id,
      message: commit.message ?? null,
      authorLogin: commit.author?.username ?? null,
      authorName: commit.author?.name ?? null,
      authoredAt: asDate(commit.timestamp),
      htmlUrl: commit.url ?? null,
    });
  }

  const defaultBranch = String(repository.default_branch ?? "main");
  const ref = typeof payload.ref === "string" ? payload.ref : "";
  const afterSha = typeof payload.after === "string" ? payload.after : undefined;
  if (ref === `refs/heads/${defaultBranch}` && afterSha && !/^0+$/.test(afterSha)) {
    await enqueueCodeIndex(tx, {
      orgId: installation.orgId,
      repoId,
      commitSha: afterSha,
      trigger: "push",
    });
  }
  return { ok: true };
}

async function handleCheckRun(tx: any, installation: { id: string; orgId: string }, payload: any) {
  const repository = payload.repository;
  const check = payload.check_run;
  if (!repository || !check) return { ok: true };
  const repoRow = await findRepoByGithubId(tx, installation.orgId, String(repository.id));
  if (!repoRow) return { ok: true };
  await upsertCheckRun(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    githubId: String(check.id),
    name: check.name,
    status: check.status,
    conclusion: check.conclusion ?? null,
    headSha: check.head_sha ?? null,
    htmlUrl: check.html_url ?? null,
    startedAt: asDate(check.started_at),
    completedAt: asDate(check.completed_at),
  });

  if (check.head_sha) {
    const rows = await tx
      .select()
      .from(pullRequest)
      .where(and(eq(pullRequest.repoId, repoRow.id), eq(pullRequest.headSha, check.head_sha)));
    for (const row of rows) {
      const status =
        check.conclusion === "success"
          ? "success"
          : check.conclusion === "failure" || check.conclusion === "timed_out"
            ? "failure"
            : check.status === "in_progress" || check.status === "queued"
              ? "pending"
              : row.checksStatus;
      await tx
        .update(pullRequest)
        .set({ checksStatus: status, updatedAt: new Date() })
        .where(eq(pullRequest.id, row.id));
      await enqueueAnalyticsRollup(tx, {
        orgId: installation.orgId,
        repoId: repoRow.id,
        pullRequestId: row.id,
      });
    }
  } else {
    await enqueueAnalyticsRollup(tx, {
      orgId: installation.orgId,
      repoId: repoRow.id,
    });
  }
  return { ok: true };
}

async function handleWorkflowRun(
  tx: any,
  installation: { id: string; orgId: string },
  payload: any,
) {
  const repository = payload.repository;
  const run = payload.workflow_run;
  if (!repository || !run) return { ok: true };
  const repoRow =
    (await findRepoByGithubId(tx, installation.orgId, String(repository.id))) ??
    (await findRepoByFullName(tx, installation.orgId, repository.full_name));
  if (!repoRow) return { ok: true };
  await upsertWorkflowRun(tx, {
    orgId: installation.orgId,
    repoId: repoRow.id,
    githubId: String(run.id),
    name: run.name ?? run.display_title ?? null,
    status: run.status,
    conclusion: run.conclusion ?? null,
    headSha: run.head_sha ?? null,
    event: run.event ?? null,
    htmlUrl: run.html_url ?? null,
    runNumber: run.run_number ?? null,
    githubCreatedAt: asDate(run.created_at),
    githubUpdatedAt: asDate(run.updated_at),
  });
  if (run.head_sha) {
    const rows = await tx
      .select()
      .from(pullRequest)
      .where(and(eq(pullRequest.repoId, repoRow.id), eq(pullRequest.headSha, run.head_sha)));
    if (rows.length === 0) {
      await enqueueAnalyticsRollup(tx, {
        orgId: installation.orgId,
        repoId: repoRow.id,
      });
    } else {
      for (const row of rows) {
        await enqueueAnalyticsRollup(tx, {
          orgId: installation.orgId,
          repoId: repoRow.id,
          pullRequestId: row.id,
        });
      }
    }
  } else {
    await enqueueAnalyticsRollup(tx, {
      orgId: installation.orgId,
      repoId: repoRow.id,
    });
  }
  return { ok: true };
}
