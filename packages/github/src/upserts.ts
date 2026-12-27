import { createId } from "@gitzmo/core";
import {
  checkRun,
  gitCommit,
  githubComment,
  githubInstallation,
  pullRequest,
  pullRequestReview,
  repo,
  workflowRun,
} from "@gitzmo/db/schema";
import { and, eq } from "drizzle-orm";

export async function upsertInstallation(
  db: any,
  values: {
    orgId: string;
    installationId: string;
    accountLogin: string;
    accountType: string;
    accountId?: string | null;
    repositorySelection?: string | null;
    permissions?: string | null;
    suspendedAt?: Date | null;
    uninstalledAt?: Date | null;
  },
) {
  const existing = await db
    .select()
    .from(githubInstallation)
    .where(eq(githubInstallation.installationId, values.installationId))
    .limit(1);
  const now = new Date();
  if (existing[0]) {
    await db
      .update(githubInstallation)
      .set({
        orgId: values.orgId,
        accountLogin: values.accountLogin,
        accountType: values.accountType,
        accountId: values.accountId ?? existing[0].accountId,
        repositorySelection: values.repositorySelection ?? existing[0].repositorySelection,
        permissions: values.permissions ?? existing[0].permissions,
        suspendedAt:
          values.suspendedAt === undefined ? existing[0].suspendedAt : values.suspendedAt,
        uninstalledAt:
          values.uninstalledAt === undefined ? existing[0].uninstalledAt : values.uninstalledAt,
        updatedAt: now,
      })
      .where(eq(githubInstallation.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("ghinst");
  await db.insert(githubInstallation).values({
    id,
    orgId: values.orgId,
    installationId: values.installationId,
    accountLogin: values.accountLogin,
    accountType: values.accountType,
    accountId: values.accountId ?? null,
    repositorySelection: values.repositorySelection ?? null,
    permissions: values.permissions ?? null,
    suspendedAt: values.suspendedAt ?? null,
    uninstalledAt: values.uninstalledAt ?? null,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function upsertRepo(
  db: any,
  values: {
    orgId: string;
    installationRowId?: string | null;
    githubId: string;
    fullName: string;
    name?: string | null;
    private?: boolean;
    defaultBranch?: string;
    htmlUrl?: string | null;
    enabled?: boolean;
  },
) {
  const existing = await db
    .select()
    .from(repo)
    .where(and(eq(repo.orgId, values.orgId), eq(repo.githubId, values.githubId)))
    .limit(1);
  const now = new Date();
  if (existing[0]) {
    await db
      .update(repo)
      .set({
        installationId: values.installationRowId ?? existing[0].installationId,
        fullName: values.fullName,
        name: values.name ?? existing[0].name,
        private: values.private ?? existing[0].private,
        defaultBranch: values.defaultBranch ?? existing[0].defaultBranch,
        htmlUrl: values.htmlUrl ?? existing[0].htmlUrl,
        enabled: values.enabled ?? existing[0].enabled,
        updatedAt: now,
      })
      .where(eq(repo.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("repo");
  await db.insert(repo).values({
    id,
    orgId: values.orgId,
    installationId: values.installationRowId ?? null,
    githubId: values.githubId,
    fullName: values.fullName,
    name: values.name ?? values.fullName.split("/")[1] ?? values.fullName,
    private: values.private ?? false,
    defaultBranch: values.defaultBranch ?? "main",
    htmlUrl: values.htmlUrl ?? null,
    enabled: values.enabled ?? true,
    syncStatus: "idle",
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function upsertPullRequest(
  db: any,
  values: {
    orgId: string;
    repoId: string;
    githubId: string;
    number: number;
    title: string;
    state: string;
    draft?: boolean;
    authorLogin?: string | null;
    authorAvatarUrl?: string | null;
    authorIsBot?: boolean;
    additions?: number | null;
    deletions?: number | null;
    labelsJson?: string | null;
    headSha?: string | null;
    baseRef?: string | null;
    headRef?: string | null;
    htmlUrl?: string | null;
    checksStatus?: string;
    githubCreatedAt?: Date | null;
    githubUpdatedAt?: Date | null;
    mergedAt?: Date | null;
    closedAt?: Date | null;
  },
) {
  const existing = await db
    .select()
    .from(pullRequest)
    .where(and(eq(pullRequest.repoId, values.repoId), eq(pullRequest.githubId, values.githubId)))
    .limit(1);
  const now = new Date();
  const row = {
    title: values.title,
    state: values.state,
    draft: values.draft ?? existing[0]?.draft ?? false,
    authorLogin: values.authorLogin ?? existing[0]?.authorLogin ?? null,
    authorAvatarUrl: values.authorAvatarUrl ?? existing[0]?.authorAvatarUrl ?? null,
    authorIsBot: values.authorIsBot ?? existing[0]?.authorIsBot ?? false,
    additions: values.additions === undefined ? (existing[0]?.additions ?? null) : values.additions,
    deletions: values.deletions === undefined ? (existing[0]?.deletions ?? null) : values.deletions,
    labelsJson: values.labelsJson ?? existing[0]?.labelsJson ?? "[]",
    headSha: values.headSha ?? existing[0]?.headSha ?? null,
    baseRef: values.baseRef ?? existing[0]?.baseRef ?? null,
    headRef: values.headRef ?? existing[0]?.headRef ?? null,
    htmlUrl: values.htmlUrl ?? existing[0]?.htmlUrl ?? null,
    checksStatus: values.checksStatus ?? existing[0]?.checksStatus ?? "unknown",
    githubCreatedAt: values.githubCreatedAt ?? existing[0]?.githubCreatedAt ?? null,
    githubUpdatedAt: values.githubUpdatedAt ?? existing[0]?.githubUpdatedAt ?? null,
    mergedAt: values.mergedAt ?? existing[0]?.mergedAt ?? null,
    closedAt: values.closedAt ?? existing[0]?.closedAt ?? null,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(pullRequest).set(row).where(eq(pullRequest.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("pr");
  await db.insert(pullRequest).values({
    id,
    orgId: values.orgId,
    repoId: values.repoId,
    githubId: values.githubId,
    number: values.number,
    ...row,
    createdAt: now,
  });
  return id;
}

export async function upsertGitCommit(
  db: any,
  values: {
    orgId: string;
    repoId: string;
    sha: string;
    message?: string | null;
    authorLogin?: string | null;
    authorName?: string | null;
    authoredAt?: Date | null;
    htmlUrl?: string | null;
    pullRequestId?: string | null;
  },
) {
  const existing = await db
    .select()
    .from(gitCommit)
    .where(and(eq(gitCommit.repoId, values.repoId), eq(gitCommit.sha, values.sha)))
    .limit(1);
  const now = new Date();
  const row = {
    message: values.message ?? null,
    authorLogin: values.authorLogin ?? null,
    authorName: values.authorName ?? null,
    authoredAt: values.authoredAt ?? null,
    htmlUrl: values.htmlUrl ?? null,
    pullRequestId: values.pullRequestId ?? null,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(gitCommit).set(row).where(eq(gitCommit.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("commit");
  await db.insert(gitCommit).values({
    id,
    orgId: values.orgId,
    repoId: values.repoId,
    sha: values.sha,
    ...row,
    createdAt: now,
  });
  return id;
}

export async function upsertPullRequestReview(
  db: any,
  values: {
    orgId: string;
    repoId: string;
    pullRequestId: string;
    githubId: string;
    state: string;
    authorLogin?: string | null;
    submittedAt?: Date | null;
    htmlUrl?: string | null;
  },
) {
  const existing = await db
    .select()
    .from(pullRequestReview)
    .where(eq(pullRequestReview.githubId, values.githubId))
    .limit(1);
  const now = new Date();
  const row = {
    state: values.state,
    authorLogin: values.authorLogin ?? null,
    submittedAt: values.submittedAt ?? null,
    htmlUrl: values.htmlUrl ?? null,
    pullRequestId: values.pullRequestId,
    repoId: values.repoId,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(pullRequestReview).set(row).where(eq(pullRequestReview.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("prrev");
  await db.insert(pullRequestReview).values({
    id,
    orgId: values.orgId,
    githubId: values.githubId,
    ...row,
    createdAt: now,
  });
  return id;
}

export async function upsertGithubComment(
  db: any,
  values: {
    orgId: string;
    repoId: string;
    pullRequestId?: string | null;
    githubId: string;
    kind: "review_comment" | "issue_comment";
    authorLogin?: string | null;
    path?: string | null;
    line?: number | null;
    githubCreatedAt?: Date | null;
    githubUpdatedAt?: Date | null;
    htmlUrl?: string | null;
  },
) {
  const existing = await db
    .select()
    .from(githubComment)
    .where(and(eq(githubComment.kind, values.kind), eq(githubComment.githubId, values.githubId)))
    .limit(1);
  const now = new Date();
  const row = {
    pullRequestId: values.pullRequestId ?? null,
    authorLogin: values.authorLogin ?? null,
    path: values.path ?? null,
    line: values.line ?? null,
    githubCreatedAt: values.githubCreatedAt ?? null,
    githubUpdatedAt: values.githubUpdatedAt ?? null,
    htmlUrl: values.htmlUrl ?? null,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(githubComment).set(row).where(eq(githubComment.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("ghcmt");
  await db.insert(githubComment).values({
    id,
    orgId: values.orgId,
    repoId: values.repoId,
    githubId: values.githubId,
    kind: values.kind,
    ...row,
    createdAt: now,
  });
  return id;
}

export async function upsertCheckRun(
  db: any,
  values: {
    orgId: string;
    repoId: string;
    githubId: string;
    name: string;
    status: string;
    conclusion?: string | null;
    headSha?: string | null;
    htmlUrl?: string | null;
    startedAt?: Date | null;
    completedAt?: Date | null;
  },
) {
  const existing = await db
    .select()
    .from(checkRun)
    .where(and(eq(checkRun.repoId, values.repoId), eq(checkRun.githubId, values.githubId)))
    .limit(1);
  const now = new Date();
  const row = {
    name: values.name,
    status: values.status,
    conclusion: values.conclusion ?? null,
    headSha: values.headSha ?? null,
    htmlUrl: values.htmlUrl ?? null,
    startedAt: values.startedAt ?? null,
    completedAt: values.completedAt ?? null,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(checkRun).set(row).where(eq(checkRun.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("check");
  await db.insert(checkRun).values({
    id,
    orgId: values.orgId,
    repoId: values.repoId,
    githubId: values.githubId,
    ...row,
    createdAt: now,
  });
  return id;
}

export async function upsertWorkflowRun(
  db: any,
  values: {
    orgId: string;
    repoId: string;
    githubId: string;
    name?: string | null;
    status: string;
    conclusion?: string | null;
    headSha?: string | null;
    event?: string | null;
    htmlUrl?: string | null;
    runNumber?: number | null;
    githubCreatedAt?: Date | null;
    githubUpdatedAt?: Date | null;
  },
) {
  const existing = await db
    .select()
    .from(workflowRun)
    .where(and(eq(workflowRun.repoId, values.repoId), eq(workflowRun.githubId, values.githubId)))
    .limit(1);
  const now = new Date();
  const row = {
    name: values.name ?? null,
    status: values.status,
    conclusion: values.conclusion ?? null,
    headSha: values.headSha ?? null,
    event: values.event ?? null,
    htmlUrl: values.htmlUrl ?? null,
    runNumber: values.runNumber ?? null,
    githubCreatedAt: values.githubCreatedAt ?? null,
    githubUpdatedAt: values.githubUpdatedAt ?? null,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(workflowRun).set(row).where(eq(workflowRun.id, existing[0].id));
    return existing[0].id as string;
  }
  const id = createId("wfrun");
  await db.insert(workflowRun).values({
    id,
    orgId: values.orgId,
    repoId: values.repoId,
    githubId: values.githubId,
    ...row,
    createdAt: now,
  });
  return id;
}
