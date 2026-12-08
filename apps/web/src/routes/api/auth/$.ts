import { createFileRoute } from "@tanstack/react-router";
import { getAuth, isAuthConfigured } from "#/lib/auth.server";

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: async ({ request }) => handleAuth(request),
      POST: async ({ request }) => handleAuth(request),
    },
  },
});

async function handleAuth(request: Request) {
  if (!isAuthConfigured()) {
    return Response.json(
      {
        error: "auth_not_configured",
        message:
          "Set DATABASE_URL, BETTER_AUTH_SECRET, and BETTER_AUTH_URL (or APP_URL) to enable auth.",
      },
      { status: 503 },
    );
  }

  return getAuth().handler(request);
}
