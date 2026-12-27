import { createId } from "@gitzmo/core";
import type { KeyEncryptionKey } from "@gitzmo/crypto";
import { andForOrg, type Database, withOrgRls } from "@gitzmo/db";
import {
  analyticsSyncCursor,
  githubInstallation,
  pullRequest,
  pullRequestEvent,
  repo,
} from "@gitzmo/db/schema";
import {
  type GitHubAppConfig,
  getInstallationToken,
  upsertCheckRun,
  upsertPullRequest,
  upsertPullRequestReview,
  upsertWorkflowRun,
  withRateLimitRetry,
} from "@gitzmo/github";
import { Octokit } from "@octokit/rest";
import { eq, isNull } from "drizzle-orm";
import { isBotLogin } from "./metrics";
import { rollupRepoAnalytics } from "./rollup";

const CURSOR_KEY = "analytics.backfill";
const CHUNK_SIZE = 10;

export type AnalyticsBackfillOptions = {
  db: Database;
  orgId: string;
  repoId?: string;
  sinceDays?: number;
  config?: GitHubAppConfig | null;
  kek?: KeyEncryptionKey | null;
  octokit?: Octokit;
  appSlug?: string;
};

type CursorProgress = {
  repoId?: string;
  lastPullNumber?: number;
  processed?: number;
};

function asDate(value: string | null | undefined) {
  return value ? new Date(value) : null;
}

function labelsJsonFromGithub(labels: unknown): string {
  if (!Array.isArray(labels)) return "[]";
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

async function loadCursor(db: Database, orgId: string, repoId: string | null) {
  return withOrgRls(db, orgId, async (tx) => {
    const rows = await tx
      .select()
      .from(analyticsSyncCursor)
      .where(
        repoId
          ? andForOrg(
              analyticsSyncCursor,
              orgId,
              eq(analyticsSyncCursor.repoId, repoId),
              eq(analyticsSyncCursor.cursorKey, CURSOR_KEY),
            )
          : andForOrg(
              analyticsSyncCursor,
              orgId,
              isNull(analyticsSyncCursor.repoId),
              eq(analyticsSyncCursor.cursorKey, CURSOR_KEY),
            ),
      )
      .limit(1);
    return rows[0] ?? null;
  });
}

async function upsertCursor(
  db: Database,
  orgId: string,
  repoId: string | null,
  patch: {
    cursorValue?: string;
    status?: string;
    progressJson?: string | null;
    error?: string | null;
    coveredFrom?: Date | null;
    coveredTo?: Date | null;
  },
) {
  return withOrgRls(db, orgId, async (tx) => {
    const existing = await tx
      .select()
      .from(analyticsSyncCursor)
      .where(
        repoId
          ? andForOrg(
              analyticsSyncCursor,
              orgId,
              eq(analyticsSyncCursor.repoId, repoId),
              eq(analyticsSyncCursor.cursorKey, CURSOR_KEY),
            )
          : andForOrg(
              analyticsSyncCursor,
              orgId,
              isNull(analyticsSyncCursor.repoId),
              eq(analyticsSyncCursor.cursorKey, CURSOR_KEY),
            ),
      )
      .limit(1);
    const now = new Date();
    if (existing[0]) {
      await tx
        .update(analyticsSyncCursor)
        .set({
          cursorValue: patch.cursorValue ?? existing[0].cursorValue,
          status: patch.status ?? existing[0].status,
          progressJson:
            patch.progressJson === undefined ? existing[0].progressJson : patch.progressJson,
          error: patch.error === undefined ? existing[0].error : patch.error,
          coveredFrom:
            patch.coveredFrom === undefined ? existing[0].coveredFrom : patch.coveredFrom,
          coveredTo: patch.coveredTo === undefined ? existing[0].coveredTo : patch.coveredTo,
          updatedAt: now,
        })
        .where(eq(analyticsSyncCursor.id, existing[0].id));
      return existing[0].id;
    }
    const id = createId("ancur");
    await tx.insert(analyticsSyncCursor).values({
      id,
      orgId,
      repoId,
      cursorKey: CURSOR_KEY,
      cursorValue: patch.cursorValue ?? "",
      status: patch.status ?? "idle",
      progressJson: patch.progressJson ?? null,
      error: patch.error ?? null,
      coveredFrom: patch.coveredFrom ?? null,
      coveredTo: patch.coveredTo ?? null,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  });
}

async function insertEvent(
  db: Database,
  values: {
    orgId: string;
    repoId: string;
    pullRequestId: string;
    eventType: string;
    actorLogin: string;
    occurredAt: Date;
    githubEventId?: string | null;
    payloadJson?: string | null;
  },
) {
  await withOrgRls(db, values.orgId, async (tx) => {
    const existing = await tx
      .select({ id: pullRequestEvent.id })
      .from(pullRequestEvent)
      .where(
        andForOrg(
          pullRequestEvent,
          values.orgId,
          eq(pullRequestEvent.pullRequestId, values.pullRequestId),
          eq(pullRequestEvent.eventType, values.eventType),
          eq(pullRequestEvent.occurredAt, values.occurredAt),
          eq(pullRequestEvent.actorLogin, values.actorLogin),
        ),
      )
      .limit(1);
    if (existing[0]) return;
    try {
      await tx.insert(pullRequestEvent).values({
        id: createId("prevt"),
        orgId: values.orgId,
        repoId: values.repoId,
        pullRequestId: values.pullRequestId,
        eventType: values.eventType,
        actorLogin: values.actorLogin,
        payloadJson: values.payloadJson ?? null,
        occurredAt: values.occurredAt,
        githubEventId: values.githubEventId ?? null,
        createdAt: new Date(),
      });
    } catch {
      // Unique conflict from a concurrent insert is safe to ignore.
    }
  });
}

async function resolveOctokit(
  options: AnalyticsBackfillOptions,
  repoRow: { installationId: string | null },
): Promise<Octokit | null> {
  if (options.octokit) return options.octokit;
  if (!options.config || !repoRow.installationId) return null;

  const installations = await options.db
    .select()
    .from(githubInstallation)
    .where(eq(githubInstallation.id, repoRow.installationId))
    .limit(1);
  const installation = installations[0];
  if (!installation) return null;

  const token = await getInstallationToken({
    config: options.config,
    installationId: installation.installationId,
    cached: {
      encryptedToken: installation.encryptedToken,
      tokenExpiresAt: installation.tokenExpiresAt,
      tokenKekId: installation.tokenKekId,
    },
    kek: options.kek,
  });

  if (token.encrypted) {
    await options.db
      .update(githubInstallation)
      .set({
        encryptedToken: token.encrypted.blob,
        tokenExpiresAt: token.encrypted.expiresAt,
        tokenKekId: token.encrypted.kekId,
        updatedAt: new Date(),
      })
      .where(eq(githubInstallation.id, installation.id));
  }

  return new Octokit({ auth: token.token });
}

async function fetchReviewsGraphql(
  octokit: Octokit,
  owner: string,
  name: string,
  pullNumber: number,
) {
  try {
    const result = await octokit.graphql<{
      repository?: {
        pullRequest?: {
          reviews?: {
            nodes?: Array<{
              databaseId?: number | null;
              state?: string | null;
              submittedAt?: string | null;
              url?: string | null;
              author?: { login?: string | null } | null;
            } | null>;
          } | null;
        } | null;
      } | null;
    }>(
      `query($owner: String!, $name: String!, $number: Int!) {
        repository(owner: $owner, name: $name) {
          pullRequest(number: $number) {
            reviews(first: 100) {
              nodes {
                databaseId
                state
                submittedAt
                url
                author { login }
              }
            }
          }
        }
      }`,
      { owner, name, number: pullNumber },
    );
    return result.repository?.pullRequest?.reviews?.nodes ?? [];
  } catch {
    return null;
  }
}

async function backfillRepoWindow(
  options: AnalyticsBackfillOptions,
  repoRow: typeof repo.$inferSelect,
  since: Date,
) {
  const orgId = options.orgId;
  const cursor = await loadCursor(options.db, orgId, repoRow.id);
  const progress: CursorProgress = cursor?.progressJson
    ? (JSON.parse(cursor.progressJson) as CursorProgress)
    : {};
  const resumeAfter = Number.parseInt(cursor?.cursorValue || "0", 10) || 0;

  await upsertCursor(options.db, orgId, repoRow.id, {
    status: "running",
    error: null,
    coveredFrom: since,
    progressJson: JSON.stringify({ ...progress, repoId: repoRow.id }),
  });

  const octokit = await resolveOctokit(options, repoRow);
  const [owner, name] = repoRow.fullName.split("/");
  if (!owner || !name) throw new Error(`Invalid full_name ${repoRow.fullName}`);

  const localPrs = await withOrgRls(options.db, orgId, async (tx) => {
    return tx
      .select()
      .from(pullRequest)
      .where(andForOrg(pullRequest, orgId, eq(pullRequest.repoId, repoRow.id)));
  });

  type WorkItem = {
    number: number;
    githubId: string;
    localId?: string;
  };
  const work: WorkItem[] = [];

  if (octokit) {
    for await (const page of octokit.paginate.iterator(octokit.rest.pulls.list, {
      owner,
      repo: name,
      state: "all",
      per_page: 50,
      sort: "updated",
      direction: "desc",
    })) {
      let reachedWindowEnd = false;
      for (const item of page.data) {
        const updatedAt = item.updated_at ? new Date(item.updated_at) : null;
        if (updatedAt && updatedAt.getTime() < since.getTime()) {
          reachedWindowEnd = true;
          break;
        }
        work.push({ number: item.number, githubId: String(item.id) });
      }
      if (reachedWindowEnd) break;
    }
  } else {
    for (const pr of localPrs) {
      const stamp = pr.githubUpdatedAt ?? pr.githubCreatedAt ?? pr.updatedAt;
      if (stamp.getTime() < since.getTime()) continue;
      work.push({ number: pr.number, githubId: pr.githubId, localId: pr.id });
    }
  }

  work.sort((a, b) => a.number - b.number);
  const pending = work.filter((item) => item.number > resumeAfter);

  let processed = progress.processed ?? 0;
  for (let i = 0; i < pending.length; i += CHUNK_SIZE) {
    const chunk = pending.slice(i, i + CHUNK_SIZE);
    for (const item of chunk) {
      let pullRequestId = item.localId ?? localPrs.find((pr) => pr.githubId === item.githubId)?.id;

      if (octokit) {
        const detail = await withRateLimitRetry(() =>
          octokit.rest.pulls.get({ owner, repo: name, pull_number: item.number }),
        );
        const pr = detail.data;
        const authorLogin = pr.user?.login ?? null;
        pullRequestId = await withOrgRls(options.db, orgId, async (tx) =>
          upsertPullRequest(tx, {
            orgId,
            repoId: repoRow.id,
            githubId: String(pr.id),
            number: pr.number,
            title: pr.title,
            state: pr.merged_at ? "merged" : pr.state,
            draft: Boolean(pr.draft),
            authorLogin,
            authorIsBot: pr.user?.type === "Bot" || isBotLogin(authorLogin),
            authorAvatarUrl: pr.user?.avatar_url ?? null,
            additions: pr.additions ?? null,
            deletions: pr.deletions ?? null,
            labelsJson: labelsJsonFromGithub(pr.labels),
            headSha: pr.head?.sha ?? null,
            baseRef: pr.base?.ref ?? null,
            headRef: pr.head?.ref ?? null,
            htmlUrl: pr.html_url ?? null,
            githubCreatedAt: asDate(pr.created_at),
            githubUpdatedAt: asDate(pr.updated_at),
            mergedAt: asDate(pr.merged_at),
            closedAt: asDate(pr.closed_at),
          }),
        );
        if (!pullRequestId) continue;
        const storedPullRequestId = pullRequestId;

        if (pr.created_at) {
          await insertEvent(options.db, {
            orgId,
            repoId: repoRow.id,
            pullRequestId: storedPullRequestId,
            eventType: "opened",
            actorLogin: authorLogin ?? "",
            occurredAt: new Date(pr.created_at),
            githubEventId: `pr:${pr.id}:opened`,
          });
        }
        if (pr.merged_at) {
          await insertEvent(options.db, {
            orgId,
            repoId: repoRow.id,
            pullRequestId: storedPullRequestId,
            eventType: "merged",
            actorLogin: pr.merged_by?.login ?? authorLogin ?? "",
            occurredAt: new Date(pr.merged_at),
            githubEventId: `pr:${pr.id}:merged`,
          });
        } else if (pr.closed_at) {
          await insertEvent(options.db, {
            orgId,
            repoId: repoRow.id,
            pullRequestId: storedPullRequestId,
            eventType: "closed",
            actorLogin: authorLogin ?? "",
            occurredAt: new Date(pr.closed_at),
            githubEventId: `pr:${pr.id}:closed`,
          });
        }

        const graphqlReviews = await fetchReviewsGraphql(octokit, owner, name, item.number);
        if (graphqlReviews) {
          for (const review of graphqlReviews) {
            if (!review?.databaseId) continue;
            const submittedAt = asDate(review.submittedAt ?? null);
            const reviewLogin = review.author?.login ?? null;
            await withOrgRls(options.db, orgId, async (tx) =>
              upsertPullRequestReview(tx, {
                orgId,
                repoId: repoRow.id,
                pullRequestId: storedPullRequestId,
                githubId: String(review.databaseId),
                state: review.state ?? "COMMENTED",
                authorLogin: reviewLogin,
                submittedAt,
                htmlUrl: review.url ?? null,
              }),
            );
            if (submittedAt) {
              const state = (review.state ?? "").toUpperCase();
              const eventType =
                state === "APPROVED"
                  ? "approved"
                  : state === "CHANGES_REQUESTED"
                    ? "changes_requested"
                    : "reviewed";
              await insertEvent(options.db, {
                orgId,
                repoId: repoRow.id,
                pullRequestId: storedPullRequestId,
                eventType,
                actorLogin: reviewLogin ?? "",
                occurredAt: submittedAt,
                githubEventId: `review:${review.databaseId}`,
              });
            }
          }
        } else {
          const reviews = await withRateLimitRetry(() =>
            octokit.rest.pulls.listReviews({
              owner,
              repo: name,
              pull_number: item.number,
              per_page: 100,
            }),
          );
          for (const review of reviews.data) {
            const submittedAt = asDate(review.submitted_at);
            const reviewLogin = review.user?.login ?? null;
            await withOrgRls(options.db, orgId, async (tx) =>
              upsertPullRequestReview(tx, {
                orgId,
                repoId: repoRow.id,
                pullRequestId: storedPullRequestId,
                githubId: String(review.id),
                state: review.state ?? "COMMENTED",
                authorLogin: reviewLogin,
                submittedAt,
                htmlUrl: review.html_url ?? null,
              }),
            );
            if (submittedAt) {
              const state = (review.state ?? "").toUpperCase();
              const eventType =
                state === "APPROVED"
                  ? "approved"
                  : state === "CHANGES_REQUESTED"
                    ? "changes_requested"
                    : "reviewed";
              await insertEvent(options.db, {
                orgId,
                repoId: repoRow.id,
                pullRequestId: storedPullRequestId,
                eventType,
                actorLogin: reviewLogin ?? "",
                occurredAt: submittedAt,
                githubEventId: `review:${review.id}`,
              });
            }
          }
        }

        if (pr.head?.sha) {
          try {
            const checks = await withRateLimitRetry(() =>
              octokit.rest.checks.listForRef({
                owner,
                repo: name,
                ref: pr.head.sha,
                per_page: 100,
              }),
            );
            for (const check of checks.data.check_runs ?? []) {
              await withOrgRls(options.db, orgId, async (tx) =>
                upsertCheckRun(tx, {
                  orgId,
                  repoId: repoRow.id,
                  githubId: String(check.id),
                  name: check.name,
                  status: check.status,
                  conclusion: check.conclusion ?? null,
                  headSha: check.head_sha ?? pr.head.sha,
                  htmlUrl: check.html_url ?? null,
                  startedAt: asDate(check.started_at),
                  completedAt: asDate(check.completed_at),
                }),
              );
            }
          } catch {
            // Checks API may be unavailable for some installations.
          }

          try {
            const runs = await withRateLimitRetry(() =>
              octokit.rest.actions.listWorkflowRunsForRepo({
                owner,
                repo: name,
                head_sha: pr.head.sha,
                per_page: 20,
              }),
            );
            for (const run of runs.data.workflow_runs ?? []) {
              await withOrgRls(options.db, orgId, async (tx) =>
                upsertWorkflowRun(tx, {
                  orgId,
                  repoId: repoRow.id,
                  githubId: String(run.id),
                  name: run.name ?? run.display_title ?? null,
                  status: run.status ?? "completed",
                  conclusion: run.conclusion ?? null,
                  headSha: run.head_sha ?? pr.head.sha,
                  event: run.event ?? null,
                  htmlUrl: run.html_url ?? null,
                  runNumber: run.run_number ?? null,
                  githubCreatedAt: asDate(run.created_at),
                  githubUpdatedAt: asDate(run.updated_at),
                }),
              );
            }
          } catch {
            // Workflow runs are optional for metric computation.
          }
        }
      }

      if (pullRequestId) {
        await rollupRepoAnalytics(options.db, {
          orgId,
          repoId: repoRow.id,
          pullRequestId,
          from: since,
          to: new Date(),
          appSlug: options.appSlug,
        });
      }

      processed += 1;
      await upsertCursor(options.db, orgId, repoRow.id, {
        cursorValue: String(item.number),
        status: "running",
        progressJson: JSON.stringify({
          repoId: repoRow.id,
          lastPullNumber: item.number,
          processed,
        }),
      });
    }
  }

  await rollupRepoAnalytics(options.db, {
    orgId,
    repoId: repoRow.id,
    from: since,
    to: new Date(),
    appSlug: options.appSlug,
  });

  await upsertCursor(options.db, orgId, repoRow.id, {
    status: "idle",
    error: null,
    coveredFrom: since,
    coveredTo: new Date(),
    cursorValue: "",
    progressJson: JSON.stringify({ repoId: repoRow.id, processed }),
  });
}

export async function analyticsBackfill(options: AnalyticsBackfillOptions) {
  const sinceDays = options.sinceDays ?? 180;
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

  const repos = await withOrgRls(options.db, options.orgId, async (tx) => {
    if (options.repoId) {
      return tx
        .select()
        .from(repo)
        .where(andForOrg(repo, options.orgId, eq(repo.id, options.repoId)));
    }
    return tx
      .select()
      .from(repo)
      .where(andForOrg(repo, options.orgId, eq(repo.enabled, true)));
  });

  await upsertCursor(options.db, options.orgId, options.repoId ?? null, {
    status: "running",
    error: null,
    coveredFrom: since,
  });

  try {
    for (const repoRow of repos) {
      try {
        await backfillRepoWindow(options, repoRow, since);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await upsertCursor(options.db, options.orgId, repoRow.id, {
          status: "error",
          error: message.slice(0, 2000),
        });
        throw error;
      }
    }
    await upsertCursor(options.db, options.orgId, options.repoId ?? null, {
      status: "idle",
      error: null,
      coveredFrom: since,
      coveredTo: new Date(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await upsertCursor(options.db, options.orgId, options.repoId ?? null, {
      status: "error",
      error: message.slice(0, 2000),
    });
    throw error;
  }
}
