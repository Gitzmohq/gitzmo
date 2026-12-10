import type { Database } from "@gitzmo/db";
import * as schema from "@gitzmo/db/schema";
import { member as memberTable, user as userTable } from "@gitzmo/db/schema";
import { type EmailSender, sendInvitationEmail } from "@gitzmo/email";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { eq } from "drizzle-orm";
import { ac, roles } from "./access";
import {
  BETA_PRIVATE_MESSAGE,
  type BetaAllowlist,
  betaRejectionResult,
  isAllowlistActive,
  isIdentityAllowed,
  parseBetaAllowlist,
} from "./beta-access";
import { assertNotLastOwner, countOwners, memberHasOwnerRole } from "./owners";

export type CreateAuthOptions = {
  db: Database;
  secret: string;
  baseURL: string;
  email: EmailSender;
  github?: {
    clientId: string;
    clientSecret: string;
  };
  trustedOrigins?: string[];
  /** Skip TanStack cookie plugin in non-Start test environments */
  enableTanstackCookies?: boolean;
  rateLimitStorage?: "memory" | "database";
  /** Prefer secure cookies (defaults to true when baseURL is https) */
  useSecureCookies?: boolean;
  /** Better Auth logger (use a redacting handler in production). */
  logger?: {
    disabled?: boolean;
    disableColors?: boolean;
    level?: "debug" | "info" | "warn" | "error";
    log?: (level: "debug" | "info" | "warn" | "error", message: string, ...args: unknown[]) => void;
  };
  /** Optional private-beta allowlist. Unset / empty lists keep access open. */
  betaAllowlist?: {
    githubLogins?: string | null;
    emails?: string | null;
  };
};

function readGithubLogin(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

function identityFromUser(user: {
  email?: string | null;
  emailVerified?: boolean | null;
  githubLogin?: string | null;
}) {
  return {
    email: user.email,
    emailVerified: user.emailVerified,
    githubLogin: user.githubLogin,
  };
}

function identityFromOAuth(data: {
  user: { email?: string | null; emailVerified?: boolean | null; githubLogin?: unknown };
  source: { oauth?: { profile?: Record<string, unknown> } };
}) {
  const profileLogin = readGithubLogin(data.source.oauth?.profile?.login);
  const mappedLogin = readGithubLogin(data.user.githubLogin);
  return {
    email: data.user.email,
    emailVerified: data.user.emailVerified,
    githubLogin: profileLogin ?? mappedLogin,
  };
}

async function persistGithubLogin(
  db: Database,
  userId: string | undefined,
  githubLogin: string | undefined,
) {
  if (!userId || !githubLogin) return;
  await db
    .update(userTable)
    .set({ githubLogin, updatedAt: new Date() })
    .where(eq(userTable.id, userId));
}

async function loadUserForAllowlist(db: Database, userId: string) {
  const [row] = await db.select().from(userTable).where(eq(userTable.id, userId)).limit(1);
  return row ?? null;
}

function throwPrivateBeta() {
  throw new APIError("FORBIDDEN", {
    message: BETA_PRIVATE_MESSAGE,
    code: "private_beta",
  });
}

/**
 * Better Auth instance for the TanStack Start host.
 * GitHub OAuth is optional until GITHUB_CLIENT_SECRET is set.
 */
export function createAuth(options: CreateAuthOptions) {
  const enableTanstackCookies = options.enableTanstackCookies ?? true;
  const useSecureCookies = options.useSecureCookies ?? options.baseURL.startsWith("https://");
  const allowlist: BetaAllowlist = parseBetaAllowlist(options.betaAllowlist ?? {});
  const allowlistEnabled = isAllowlistActive(allowlist);

  return betterAuth({
    database: drizzleAdapter(options.db, {
      provider: "pg",
      schema,
    }),
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins ?? [options.baseURL],
    logger: options.logger,
    advanced: {
      useSecureCookies,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: useSecureCookies,
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      // Memory until a dedicated rateLimit table + shared store land.
      storage: options.rateLimitStorage ?? "memory",
      customRules: {
        "/sign-in/social": { window: 60, max: 20 },
        "/organization/invite-member": { window: 60, max: 30 },
        "/organization/accept-invitation": { window: 60, max: 30 },
      },
    },
    user: {
      additionalFields: {
        githubLogin: {
          type: "string",
          required: false,
          // mapProfileToUser must be allowed to supply this on OAuth create.
          input: true,
          returned: true,
        },
      },
      validateUserInfo: async ({ user, source }) => {
        const identity = identityFromOAuth({ user, source });
        if (allowlistEnabled && !isIdentityAllowed(identity, allowlist)) {
          return betaRejectionResult();
        }
        // Keep login fresh for session allowlist checks after sign-in.
        if (typeof user.id === "string") {
          await persistGithubLogin(options.db, user.id, identity.githubLogin);
        }
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (
              allowlistEnabled &&
              !isIdentityAllowed(
                identityFromUser(
                  user as { email?: string; emailVerified?: boolean; githubLogin?: string },
                ),
                allowlist,
              )
            ) {
              throwPrivateBeta();
            }
            return { data: user };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (!allowlistEnabled) return { data: session };
            const row = await loadUserForAllowlist(options.db, session.userId);
            if (!row || !isIdentityAllowed(identityFromUser(row), allowlist)) {
              throwPrivateBeta();
            }
            return { data: session };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // githubLogin is OAuth-owned; never accept it from client update payloads.
        if (
          ctx.path === "/update-user" &&
          ctx.body &&
          typeof ctx.body === "object" &&
          "githubLogin" in ctx.body
        ) {
          delete (ctx.body as { githubLogin?: unknown }).githubLogin;
        }

        if (!allowlistEnabled) return;
        // Public auth endpoints that must stay reachable without a session.
        if (
          ctx.path === "/ok" ||
          ctx.path === "/error" ||
          ctx.path === "/sign-in/social" ||
          ctx.path.startsWith("/callback/") ||
          ctx.path === "/get-session" ||
          ctx.path === "/sign-out"
        ) {
          return;
        }
        const session = await getSessionFromCtx(ctx);
        if (!session) return;
        const row = await loadUserForAllowlist(options.db, session.user.id);
        const githubLogin =
          readGithubLogin((session.user as { githubLogin?: unknown }).githubLogin) ??
          row?.githubLogin;
        if (
          !isIdentityAllowed(
            {
              email: session.user.email,
              emailVerified: session.user.emailVerified,
              githubLogin,
            },
            allowlist,
          )
        ) {
          throwPrivateBeta();
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (!allowlistEnabled) return;
        if (ctx.path !== "/get-session") return;
        const returned = ctx.context.returned;
        if (!returned || returned instanceof APIError) return;
        const payload = returned as {
          user?: {
            id: string;
            email?: string;
            emailVerified?: boolean;
            githubLogin?: string | null;
          };
          session?: { token?: string };
        };
        if (!payload.user) return;
        const row = await loadUserForAllowlist(options.db, payload.user.id);
        const githubLogin = readGithubLogin(payload.user.githubLogin) ?? row?.githubLogin;
        if (
          !isIdentityAllowed(
            {
              email: payload.user.email,
              emailVerified: payload.user.emailVerified,
              githubLogin,
            },
            allowlist,
          )
        ) {
          if (payload.session?.token) {
            await ctx.context.internalAdapter.deleteSession(payload.session.token);
          }
          return ctx.json(null);
        }
      }),
    },
    socialProviders: options.github
      ? {
          github: {
            clientId: options.github.clientId,
            clientSecret: options.github.clientSecret,
            // Identity only — repo access comes from the GitHub App installation later.
            scope: ["read:user", "user:email"],
            mapProfileToUser: (profile) => ({
              githubLogin: profile.login,
            }),
          },
        }
      : undefined,
    onAPIError: {
      errorURL: `${options.baseURL}/sign-in`,
    },
    plugins: [
      organization({
        ac,
        roles,
        creatorRole: "owner",
        invitationExpiresIn: 60 * 60 * 48,
        requireEmailVerificationOnInvitation: true,
        cancelPendingInvitationsOnReInvite: true,
        teams: {
          enabled: true,
        },
        async sendInvitationEmail(data) {
          const inviteLink = `${options.baseURL}/invite/${data.id}`;
          await sendInvitationEmail(options.email, {
            email: data.email,
            invitedByUsername: data.inviter.user.name || data.inviter.user.email,
            invitedByEmail: data.inviter.user.email,
            organizationName: data.organization.name,
            inviteLink,
          });
        },
        organizationHooks: {
          beforeCreateInvitation: async ({ invitation }) => {
            if (!allowlistEnabled) return;
            // Org invites are email-addressed and must not bypass the beta gate.
            // With a GitHub-login-only allowlist (no emails), all invites are rejected.
            if (!isIdentityAllowed({ email: invitation.email, emailVerified: true }, allowlist)) {
              throwPrivateBeta();
            }
          },
          beforeAcceptInvitation: async ({ user }) => {
            if (!allowlistEnabled) return;
            const row = await loadUserForAllowlist(options.db, user.id);
            const githubLogin =
              readGithubLogin((user as { githubLogin?: unknown }).githubLogin) ?? row?.githubLogin;
            if (
              !isIdentityAllowed(
                {
                  email: user.email,
                  emailVerified: user.emailVerified,
                  githubLogin,
                },
                allowlist,
              )
            ) {
              throwPrivateBeta();
            }
          },
          beforeUpdateMemberRole: async ({ member, newRole, organization }) => {
            const members = await options.db
              .select()
              .from(memberTable)
              .where(eq(memberTable.organizationId, organization.id));
            assertNotLastOwner({
              targetMemberRole: member.role,
              nextRole: newRole,
              ownerCount: countOwners(members),
              action: "update-role",
            });
          },
          beforeRemoveMember: async ({ member, organization }) => {
            if (!memberHasOwnerRole(member.role)) return;
            const members = await options.db
              .select()
              .from(memberTable)
              .where(eq(memberTable.organizationId, organization.id));
            assertNotLastOwner({
              targetMemberRole: member.role,
              ownerCount: countOwners(members),
              action: "remove",
            });
          },
        },
      }),
      ...(enableTanstackCookies ? [tanstackStartCookies()] : []),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Helper for app server functions: treat non-allowlisted sessions as logged out. */
export async function sessionIfAllowlisted<
  T extends {
    user: { id: string; email: string; emailVerified: boolean; githubLogin?: string | null };
  },
>(session: T | null, options: { db: Database; allowlist: BetaAllowlist }): Promise<T | null> {
  if (!session) return null;
  if (!isAllowlistActive(options.allowlist)) return session;
  const row = await loadUserForAllowlist(options.db, session.user.id);
  const githubLogin = readGithubLogin(session.user.githubLogin) ?? row?.githubLogin;
  if (
    !isIdentityAllowed(
      {
        email: session.user.email,
        emailVerified: session.user.emailVerified,
        githubLogin,
      },
      options.allowlist,
    )
  ) {
    return null;
  }
  return session;
}

export { parseBetaAllowlist };
