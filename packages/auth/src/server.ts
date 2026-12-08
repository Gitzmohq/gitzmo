import type { Database } from "@gitzmo/db";
import * as schema from "@gitzmo/db/schema";
import { member as memberTable } from "@gitzmo/db/schema";
import { type EmailSender, sendInvitationEmail } from "@gitzmo/email";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { eq } from "drizzle-orm";
import { ac, roles } from "./access";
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
};

/**
 * Better Auth instance for the TanStack Start host.
 * GitHub OAuth is optional until GITHUB_CLIENT_SECRET is set.
 */
export function createAuth(options: CreateAuthOptions) {
  const enableTanstackCookies = options.enableTanstackCookies ?? true;
  const useSecureCookies = options.useSecureCookies ?? options.baseURL.startsWith("https://");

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
    socialProviders: options.github
      ? {
          github: {
            clientId: options.github.clientId,
            clientSecret: options.github.clientSecret,
            // Identity only — repo access comes from the GitHub App installation later.
            scope: ["read:user", "user:email"],
          },
        }
      : undefined,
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
