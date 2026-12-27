import type { KeyEncryptionKey } from "@gitzmo/crypto";
import { githubInstallation, repo } from "@gitzmo/db/schema";
import { Octokit } from "@octokit/rest";
import { and, eq } from "drizzle-orm";
import { type GitHubAppConfig, getInstallationToken } from "./app";
import { withRateLimitRetry } from "./rate-limit";
import { upsertGitCommit, upsertPullRequest, upsertRepo } from "./upserts";

export async function backfillRepo(options: {
  db: any;
  config: GitHubAppConfig;
  orgId: string;
  repoId: string;
  kek?: KeyEncryptionKey | null;
  maxPulls?: number;
}) {
  const rows = await options.db.select().from(repo).where(eq(repo.id, options.repoId)).limit(1);
  const repoRow = rows[0];
  if (!repoRow || repoRow.orgId !== options.orgId) {
    throw new Error("Repo not found for org");
  }

  await options.db
    .update(repo)
    .set({ syncStatus: "syncing", updatedAt: new Date() })
    .where(eq(repo.id, repoRow.id));

  try {
    if (!repoRow.installationId) {
      throw new Error("Repo is missing installation link");
    }
    const installations = await options.db
      .select()
      .from(githubInstallation)
      .where(eq(githubInstallation.id, repoRow.installationId))
      .limit(1);
    const installation = installations[0];
    if (!installation) throw new Error("Installation not found");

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

    const authed = new Octokit({ auth: token.token });
    const [owner, name] = repoRow.fullName.split("/");
    if (!owner || !name) throw new Error(`Invalid full_name ${repoRow.fullName}`);

    const repoInfo = await withRateLimitRetry(() => authed.rest.repos.get({ owner, repo: name }));
    await upsertRepo(options.db, {
      orgId: options.orgId,
      installationRowId: installation.id,
      githubId: String(repoInfo.data.id),
      fullName: repoInfo.data.full_name,
      name: repoInfo.data.name,
      private: repoInfo.data.private,
      defaultBranch: repoInfo.data.default_branch,
      htmlUrl: repoInfo.data.html_url,
      enabled: repoRow.enabled,
    });

    const maxPulls = options.maxPulls ?? 100;
    let pulled = 0;
    for await (const page of authed.paginate.iterator(authed.rest.pulls.list, {
      owner,
      repo: name,
      state: "all",
      per_page: 50,
      sort: "updated",
      direction: "desc",
    })) {
      for (const pr of page.data) {
        await upsertPullRequest(options.db, {
          orgId: options.orgId,
          repoId: repoRow.id,
          githubId: String(pr.id),
          number: pr.number,
          title: pr.title,
          state: pr.merged_at ? "merged" : pr.state,
          draft: Boolean(pr.draft),
          authorLogin: pr.user?.login ?? null,
          authorAvatarUrl: pr.user?.avatar_url ?? null,
          headSha: pr.head?.sha ?? null,
          baseRef: pr.base?.ref ?? null,
          headRef: pr.head?.ref ?? null,
          htmlUrl: pr.html_url,
          githubCreatedAt: pr.created_at ? new Date(pr.created_at) : null,
          githubUpdatedAt: pr.updated_at ? new Date(pr.updated_at) : null,
          mergedAt: pr.merged_at ? new Date(pr.merged_at) : null,
          closedAt: pr.closed_at ? new Date(pr.closed_at) : null,
        });

        const commits = await withRateLimitRetry(() =>
          authed.rest.pulls.listCommits({
            owner,
            repo: name,
            pull_number: pr.number,
            per_page: 30,
          }),
        );
        for (const commit of commits.data) {
          await upsertGitCommit(options.db, {
            orgId: options.orgId,
            repoId: repoRow.id,
            sha: commit.sha,
            message: commit.commit.message,
            authorLogin: commit.author?.login ?? null,
            authorName: commit.commit.author?.name ?? null,
            authoredAt: commit.commit.author?.date ? new Date(commit.commit.author.date) : null,
            htmlUrl: commit.html_url,
          });
        }

        pulled += 1;
        if (pulled >= maxPulls) break;
      }
      if (pulled >= maxPulls) break;
    }

    await options.db
      .update(repo)
      .set({ syncStatus: "idle", lastSyncedAt: new Date(), updatedAt: new Date() })
      .where(eq(repo.id, repoRow.id));

    try {
      const { enqueueJobDeduped } = await import("@gitzmo/jobs");
      await enqueueJobDeduped(options.db, {
        name: "code.index",
        orgId: options.orgId,
        payload: {
          orgId: options.orgId,
          repoId: repoRow.id,
          trigger: "sync",
        },
      });
    } catch {
      // Soft-fail when code-index jobs are unavailable.
    }
  } catch (error) {
    await options.db
      .update(repo)
      .set({ syncStatus: "error", updatedAt: new Date() })
      .where(and(eq(repo.id, options.repoId)));
    throw error;
  }
}
