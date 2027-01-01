import { canConfigureRepos } from "@gitzmo/auth";
import { hasGitHubOAuth } from "@gitzmo/config";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { githubInstallState } from "@gitzmo/db/schema";
import type { GitHubAppConfig } from "@gitzmo/github";
import { and, eq, isNull } from "drizzle-orm";
import { getAuth, getAuthContext, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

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

async function requireSessionMembership(orgId: string, headers: Headers) {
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

/** Keep this out of github.functions.ts so client imports cannot pull ./db.server. */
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
  } = await import("@gitzmo/github");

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
