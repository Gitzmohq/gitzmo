import { createFileRoute } from "@tanstack/react-router";
import { getAuthOrNull } from "#/lib/auth";

/**
 * Better Auth HTTP handler mount point.
 * Returns 503 until DATABASE_URL / BETTER_AUTH_SECRET / BETTER_AUTH_URL are set
 * and a db-backed auth instance is created.
 */
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: async ({ request }) => handleAuth(request),
      POST: async ({ request }) => handleAuth(request),
    },
  },
});

async function handleAuth(_request: Request) {
  const auth = getAuthOrNull();
  if (!auth) {
    return Response.json(
      {
        error: "auth_not_configured",
        message: "Set DATABASE_URL, BETTER_AUTH_SECRET, and BETTER_AUTH_URL to enable auth.",
      },
      { status: 503 },
    );
  }

  return Response.json(
    {
      error: "auth_db_not_connected",
      message: "Auth config is present; connect createAuth(db) in a follow-up.",
    },
    { status: 501 },
  );
}
