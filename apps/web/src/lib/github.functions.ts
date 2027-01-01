import {
  canConfigureRepos,
  canViewRepos,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import { hasGitHubOAuth } from "@gitzmo/config";
import { createId } from "@gitzmo/core";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { githubInstallation, githubInstallState, pullRequest, repo } from "@gitzmo/db/schema";
import type { GitHubAppConfig } from "@gitzmo/github";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getAuth, getAuthContext, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

/** Keep Octokit / node:crypto off the client graph. */
async function githubApi() {
  return import("@gitzmo/github");
}

function requireGithubAppConfig(): GitHubAppConfig {
  const { env } = getAuthContext();
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY || !env.GITHUB_WEBHOOK_SECRET) {
    throw new Error("GitHub App is not configured (GITHUB_APP_ID / PRIVATE_KEY / WEBHOOK_SECRET)");
  }
  return {
    appId: env.GITHUB_APP_ID,
    privateKey: env.GITHUB_APP_PRIVATE_KEY,
    webhookSecret: env.GITHUB_WEBHOOK_SECRET,
    appSlug: env.GITHUB_APP_SLUG ?? "gitzmo-bot",
  };
}

function requireGithubConnectOAuth() {
  const { env } = getAuthContext();
  if (!hasGitHubOAuth(env)) {
    throw new Error(
      "Connect GitHub requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET for installation ownership checks",
    );
  }
  return env;
}

async function requireSessionMembership(orgId: string, headers = getRequestHeaders()) {
  if (!isAuthConfigured()) throw new Error("Auth is not configured");
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new Error("Unauthorized");
  await getAuth().api.setActiveOrganization({
    headers,
    body: { organizationId: orgId },
  });
  const org = await getAuth().api.getFullOrganization({ headers });
  if (!org || org.id !== orgId) throw new Error("Organization not found");
  const membership = org.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  if (!membership) throw new Error("Forbidden");
  return { session, org, membership, headers };
}

export const listInstallations = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) =>
      tx
        .select()
        .from(githubInstallation)
        .where(
          and(forOrg(githubInstallation, data.orgId), isNull(githubInstallation.uninstalledAt)),
        )
        .orderBy(desc(githubInstallation.createdAt)),
    );
  });

export const listRepos = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(forOrg(repo, data.orgId))
        .orderBy(desc(repo.updatedAt));
      if (repos.length === 0) return [];

      const openPrs = await tx
        .select({
          repoId: pullRequest.repoId,
          id: pullRequest.id,
        })
        .from(pullRequest)
        .where(and(forOrg(pullRequest, data.orgId), eq(pullRequest.state, "open")));

      const counts = new Map<string, number>();
      for (const row of openPrs) {
        counts.set(row.repoId, (counts.get(row.repoId) ?? 0) + 1);
      }

      return repos.map((item) => ({
        ...item,
        openPrCount: counts.get(item.id) ?? 0,
      }));
    });
  });

export const listPullRequests = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string }) => input)
  .handler(async ({ data }) => {
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      if (!repos[0]) throw new Error("Repo not found");
      return tx
        .select()
        .from(pullRequest)
        .where(and(forOrg(pullRequest, data.orgId), eq(pullRequest.repoId, data.repoId)))
        .orderBy(desc(pullRequest.githubUpdatedAt), desc(pullRequest.updatedAt))
        .limit(100);
    });
  });

export const setRepoEnabled = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; repoId: string; enabled: boolean }) => input)
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "repo", action: "configure" },
      data.orgId,
    );
    const db = getDb();
    await withOrgRls(db, data.orgId, async (tx) => {
      await tx
        .update(repo)
        .set({ enabled: data.enabled, updatedAt: new Date() })
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)));
    });
    return { ok: true };
  });

export const startGithubConnect = createServerFn({ method: "POST" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    if (!canConfigureRepos(membership.role)) throw new Error("Forbidden");
    const { env } = getAuthContext();
    const secret = env.BETTER_AUTH_SECRET;
    if (!secret) throw new Error("BETTER_AUTH_SECRET required to sign install state");
    requireGithubAppConfig();
    requireGithubConnectOAuth();
    const { createInstallState, githubAppInstallUrl } = await githubApi();

    const { state, nonce, expiresAt } = createInstallState(
      { orgId: data.orgId, userId: session.user.id },
      secret,
    );
    const db = getDb();
    await withOrgRls(db, data.orgId, async (tx) => {
      await tx.insert(githubInstallState).values({
        id: createId("ghstate"),
        orgId: data.orgId,
        userId: session.user.id,
        nonce,
        expiresAt,
        createdAt: new Date(),
      });
    });

    const url = githubAppInstallUrl({
      appSlug: env.GITHUB_APP_SLUG ?? "gitzmo-bot",
      state,
    });
    return { url };
  });

export async function completeGithubSetupWithHeaders(
  headers: Headers,
  data: { installationId: string; setupAction?: string | null; state: string },
) {
  if (!isAuthConfigured()) throw new Error("Auth is not configured");
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new Error("Unauthorized");

  const { env } = getAuthContext();
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET required");
  const config = requireGithubAppConfig();
  const {
    verifyInstallState,
    getInstallationById,
    upsertInstallation,
    upsertRepo,
    enqueueRepoSync,
    createInstallationOctokit,
    GITHUB_CONNECT_COOKIE,
    readCookieValue,
    unsealGithubConnectCookie,
    assertUserCanAdministerInstallation,
  } = await githubApi();

  const payload = verifyInstallState(data.state, secret);
  if (!payload || payload.userId !== session.user.id) {
    throw new Error("Invalid or expired install state");
  }

  const { membership, org } = await requireSessionMembership(payload.orgId, headers);
  if (!canConfigureRepos(membership.role)) throw new Error("Forbidden");
  const orgSlug = org.slug;

  const db = getDb();
  const states = await withOrgRls(db, payload.orgId, async (tx) =>
    tx
      .select()
      .from(githubInstallState)
      .where(
        and(
          forOrg(githubInstallState, payload.orgId),
          eq(githubInstallState.nonce, payload.nonce),
          isNull(githubInstallState.consumedAt),
        ),
      )
      .limit(1),
  );
  const stateRow = states[0];
  if (!stateRow || stateRow.expiresAt.getTime() < Date.now()) {
    throw new Error("Install state not found or expired");
  }

  requireGithubConnectOAuth();
  const sealed = readCookieValue(headers.get("cookie"), GITHUB_CONNECT_COOKIE);
  const connect = sealed ? unsealGithubConnectCookie(sealed, secret) : null;
  if (
    !connect ||
    connect.userId !== session.user.id ||
    connect.state !== data.state ||
    (connect.installationId && connect.installationId !== data.installationId)
  ) {
    throw new Error("GitHub authorization is required to connect this installation");
  }

  const adminCheck = await assertUserCanAdministerInstallation({
    userAccessToken: connect.accessToken,
    installationId: data.installationId,
  });

  const installation = await getInstallationById(config, data.installationId);
  const accountLogin =
    installation.account && "login" in installation.account
      ? installation.account.login
      : adminCheck.accountLogin;
  if (!accountLogin) throw new Error("Installation account login missing");

  await withOrgRls(db, payload.orgId, async (tx) => {
    await tx
      .update(githubInstallState)
      .set({ consumedAt: new Date() })
      .where(eq(githubInstallState.id, stateRow.id));

    if (data.setupAction === "request") {
      return;
    }

    const installationRowId = await upsertInstallation(tx, {
      orgId: payload.orgId,
      installationId: String(installation.id),
      accountLogin,
      accountType:
        installation.account && "type" in installation.account
          ? String(installation.account.type)
          : (adminCheck.accountType ?? "Organization"),
      accountId:
        installation.account && "id" in installation.account
          ? String(installation.account.id)
          : adminCheck.accountId,
      repositorySelection: installation.repository_selection,
      permissions: installation.permissions ? JSON.stringify(installation.permissions) : null,
      suspendedAt: installation.suspended_at ? new Date(installation.suspended_at) : null,
      uninstalledAt: null,
    });

    // Seed currently accessible repos (best-effort; webhooks keep it fresh).
    try {
      const octokit = createInstallationOctokit(config, Number(installation.id));
      for await (const page of octokit.paginate.iterator(
        octokit.rest.apps.listReposAccessibleToInstallation,
        { per_page: 100 },
      )) {
        for (const item of page.data) {
          const repoId = await upsertRepo(tx, {
            orgId: payload.orgId,
            installationRowId,
            githubId: String(item.id),
            fullName: item.full_name,
            name: item.name,
            private: Boolean(item.private),
            defaultBranch: item.default_branch ?? "main",
            htmlUrl: item.html_url,
            enabled: true,
          });
          await enqueueRepoSync(tx, payload.orgId, repoId);
        }
      }
    } catch {
      // Installation link still succeeds; sync can retry via worker/webhooks.
    }
  });

  return { orgId: payload.orgId, orgSlug: orgSlug ?? null };
}

export const completeGithubSetup = createServerFn({ method: "POST" })
  .validator(
    (input: { installationId: string; setupAction?: string | null; state: string }) => input,
  )
  .handler(async ({ data }) => completeGithubSetupWithHeaders(getRequestHeaders(), data));

export const disconnectInstallation = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; installationRowId: string }) => input)
  .handler(async ({ data }) => {
    const { session, membership } = await requireSessionMembership(data.orgId);
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "repo", action: "configure" },
      data.orgId,
    );
    const db = getDb();
    await withOrgRls(db, data.orgId, async (tx) => {
      await tx
        .update(githubInstallation)
        .set({
          uninstalledAt: new Date(),
          encryptedToken: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            forOrg(githubInstallation, data.orgId),
            eq(githubInstallation.id, data.installationRowId),
          ),
        );
      await tx
        .update(repo)
        .set({ enabled: false, updatedAt: new Date() })
        .where(and(forOrg(repo, data.orgId), eq(repo.installationId, data.installationRowId)));
    });
    return { ok: true };
  });
