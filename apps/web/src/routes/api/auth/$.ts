import { withConnectionRetry } from "@gitzmo/db";
import { createConsoleLogger, sanitizeErrorForLog } from "@gitzmo/observability";
import { createFileRoute } from "@tanstack/react-router";
import { getAuth, isAuthConfigured } from "#/lib/auth.server";

const log = createConsoleLogger("web.auth");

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

  try {
    // Session lookups are GET and safe to retry once after Neon idle disconnects.
    if (request.method === "GET") {
      return await withConnectionRetry(() => getAuth().handler(request));
    }
    return await getAuth().handler(request);
  } catch (error) {
    log.error("auth handler failed", { error: sanitizeErrorForLog(error) });
    return Response.json({ error: "auth_internal_error" }, { status: 500 });
  }
}
