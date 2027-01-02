import type { Database } from "@gitzmo/db";
import * as schema from "@gitzmo/db/schema";
import { member as memberTable, user as userTable } from "@gitzmo/db/schema";
import { type EmailSender, sendInvitationEmail, sendPasswordResetEmail } from "@gitzmo/email";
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
  isAllowlistActive,
  isIdentityAllowed,
  parseBetaAllowlist,
} from "./beta-access";
import { parseInstanceAdminEmails, resolveIsInstanceAdmin } from "./instance-admin";
import { assertNotLastOwner, countOwners, memberHasOwnerRole } from "./owners";
import {
  canSignUpEmail,
  isFirstUserSetup,
  normalizeEmail,
  SIGNUP_CLOSED_MESSAGE,
} from "./signup-gate";

export type CreateAuthOptions = {
  db: Database;
  secret: string;
  baseURL: string;
  email: EmailSender;
  /** @deprecated GitHub OAuth login removed; identity is email/password. */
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

function throwSignupClosed() {
  throw new APIError("FORBIDDEN", {
    message: SIGNUP_CLOSED_MESSAGE,
    code: "signup_closed",
  });
}

const PUBLIC_AUTH_PATHS = new Set([
  "/ok",
  "/error",
  "/sign-in/email",
  "/sign-up/email",
  "/request-password-reset",
  "/reset-password",
  "/get-session",
  "/sign-out",
]);

/**
 * Better Auth instance for the TanStack Start host.
 * Identity is email/password. GitHub App installation remains separate for repo access.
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
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 60, max: 10 },
        "/request-password-reset": { window: 60, max: 5 },
        "/reset-password": { window: 60, max: 10 },
        "/organization/invite-member": { window: 60, max: 30 },
        "/organization/accept-invitation": { window: 60, max: 30 },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        // Fire-and-forget timing: Better Auth also backgrounds this when possible.
        void sendPasswordResetEmail(options.email, {
          email: user.email,
          name: user.name,
          resetLink: url,
        });
      },
    },
    user: {
      additionalFields: {
        githubLogin: {
          type: "string",
          required: false,
          // Historical OAuth field; never accept from client update payloads.
          input: false,
          returned: true,
        },
        isInstanceAdmin: {
          type: "boolean",
          required: false,
          defaultValue: false,
          // Never accept from client payloads; set only at bootstrap / migration / ops.
          input: false,
          returned: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const email = typeof user.email === "string" ? user.email : "";
            if (!(await canSignUpEmail(options.db, email))) {
              throwSignupClosed();
            }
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
            const firstUser = await isFirstUserSetup(options.db);
            return {
              data: {
                ...user,
                email: normalizeEmail(email) || user.email,
                ...(firstUser ? { isInstanceAdmin: true } : {}),
              },
            };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const row = await loadUserForAllowlist(options.db, session.userId);
            if (allowlistEnabled) {
              if (!row || !isIdentityAllowed(identityFromUser(row), allowlist)) {
                throwPrivateBeta();
              }
            }
            // Persist instance-admin when the email is listed in INSTANCE_ADMIN_EMAILS.
            const email = row?.email || "";
            const listed = parseInstanceAdminEmails(process.env.INSTANCE_ADMIN_EMAILS).has(
              normalizeEmail(email),
            );
            if (listed && row && !row.isInstanceAdmin) {
              await options.db
                .update(userTable)
                .set({ isInstanceAdmin: true, updatedAt: new Date() })
                .where(eq(userTable.id, session.userId));
            }
            return { data: session };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // githubLogin / isInstanceAdmin are server-owned; never accept from client update payloads.
        if (ctx.path === "/update-user" && ctx.body && typeof ctx.body === "object") {
          if ("githubLogin" in ctx.body) {
            delete (ctx.body as { githubLogin?: unknown }).githubLogin;
          }
          if ("isInstanceAdmin" in ctx.body) {
            delete (ctx.body as { isInstanceAdmin?: unknown }).isInstanceAdmin;
          }
        }

        if (ctx.path === "/sign-up/email") {
          const body = ctx.body as { email?: unknown } | undefined;
          const email = typeof body?.email === "string" ? body.email : "";
          if (!(await canSignUpEmail(options.db, email))) {
            throwSignupClosed();
          }
        }

        if (!allowlistEnabled) return;
        // Public auth endpoints that must stay reachable without a session.
        if (
          PUBLIC_AUTH_PATHS.has(ctx.path) ||
          ctx.path.startsWith("/callback/") ||
          ctx.path.startsWith("/reset-password/")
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
        /**
         * On self-hosted installs, only instance admins create organizations freely.
         * Invited users join via invitation; org ownership must not imply instance powers.
         * Hosted leaves GITZMO_SELF_HOST unset so existing multi-org behavior stays open.
         */
        allowUserToCreateOrganization: async (user) => {
          const selfHost = String(process.env.GITZMO_SELF_HOST || "")
            .trim()
            .toLowerCase();
          if (selfHost !== "1" && selfHost !== "true") {
            return true;
          }
          const row = await loadUserForAllowlist(options.db, user.id);
          return resolveIsInstanceAdmin({
            email: user.email ?? row?.email,
            isInstanceAdmin:
              (user as { isInstanceAdmin?: boolean | null }).isInstanceAdmin ??
              row?.isInstanceAdmin ??
              false,
          });
        },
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
