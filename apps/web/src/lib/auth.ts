import { createAuth } from "@gitzmo/auth";

/**
 * Auth wiring stub for TanStack Start.
 * A real DATABASE_URL + secrets are required before createAuth can serve traffic.
 */
export function getAuthOrNull() {
  const databaseUrl = process.env.DATABASE_URL;
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL ?? process.env.APP_URL;

  if (!databaseUrl || !secret || !baseURL) {
    return null;
  }

  // Lazy import keeps the spike route runnable without Postgres.
  return {
    configured: true as const,
    // Callers that need a live instance should create the db client and pass it in.
    create: (db: Parameters<typeof createAuth>[0]["db"]) =>
      createAuth({
        db,
        secret,
        baseURL,
        github:
          process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
            ? {
                clientId: process.env.GITHUB_CLIENT_ID,
                clientSecret: process.env.GITHUB_CLIENT_SECRET,
              }
            : undefined,
      }),
  };
}
