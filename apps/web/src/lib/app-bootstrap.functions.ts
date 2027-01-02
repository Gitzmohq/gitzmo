import { isBetaNoticeEnabled } from "@gitzmo/auth";
import { parseEnv } from "@gitzmo/config";
import { getInstanceVersion } from "@gitzmo/core";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { organizationsFromParallelBootstrap } from "./app-bootstrap";
import { getAuth, isAuthConfigured } from "./auth.server";
import { sanitizeSessionForClient } from "./sanitize-session";

/**
 * Single round-trip for the authenticated app shell: session + organizations.
 * Avoids the previous getSession → listOrganizations waterfall (and the nested
 * getSession inside listOrganizations).
 *
 * Session tokens are stripped before the payload leaves the server.
 */
export const getAppBootstrap = createServerFn({ method: "GET" }).handler(async () => {
  const betaNotice = isBetaNoticeEnabled(parseEnv(process.env).BETA_NOTICE_ENABLED);
  const instanceVersion = getInstanceVersion().version;

  if (!isAuthConfigured()) {
    return {
      session: null,
      organizations: [] as Array<{ id: string; name: string; slug: string; logo?: string | null }>,
      betaNotice,
      instanceVersion,
    };
  }
  const headers = getRequestHeaders();
  type OrgRow = { id: string; name: string; slug: string; logo?: string | null };
  // Session and org list both authenticate from the same request cookies, so
  // fetch them together. On Neon this overlaps cold-start latency instead of
  // paying two serial round trips. Org failures are only ignored when there is
  // no session; a signed-in user must see the error UI instead of onboarding.
  const [session, organizationsOutcome] = await Promise.all([
    getAuth().api.getSession({ headers }),
    getAuth()
      .api.listOrganizations({ headers })
      .then(
        (orgs) => ({ ok: true as const, orgs: (orgs ?? []) as OrgRow[] }),
        (error: unknown) => ({ ok: false as const, error }),
      ),
  ]);
  const organizations = organizationsFromParallelBootstrap(session, organizationsOutcome);
  return {
    session: sanitizeSessionForClient(session),
    organizations,
    betaNotice,
    instanceVersion,
  };
});
