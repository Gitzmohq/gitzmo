import type { Database } from "@gitzmo/db";
import * as schema from "@gitzmo/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { ac, roles } from "./access";

export type CreateAuthOptions = {
  db: Database;
  secret: string;
  baseURL: string;
  github?: {
    clientId: string;
    clientSecret: string;
  };
  trustedOrigins?: string[];
};

/**
 * Better Auth instance for the TanStack Start host.
 * MCP OAuth (@better-auth/mcp) and API keys are wired in a later pass;
 * dynamic client registration stays off.
 */
export function createAuth(options: CreateAuthOptions) {
  return betterAuth({
    database: drizzleAdapter(options.db, {
      provider: "pg",
      schema,
    }),
    secret: options.secret,
    baseURL: options.baseURL,
    trustedOrigins: options.trustedOrigins ?? [options.baseURL],
    socialProviders: options.github
      ? {
          github: {
            clientId: options.github.clientId,
            clientSecret: options.github.clientSecret,
          },
        }
      : undefined,
    plugins: [
      organization({
        ac,
        roles,
        requireEmailVerificationOnInvitation: true,
        invitationExpiresIn: 60 * 60 * 48,
        teams: {
          enabled: true,
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
