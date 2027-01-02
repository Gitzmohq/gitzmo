import { isBetaNoticeEnabled } from "@gitzmo/auth";
import { parseEnv } from "@gitzmo/config";
import { getInstanceVersion } from "@gitzmo/core";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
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
  const session = await getAuth().api.getSession({ headers });
  if (!session) {
    return {
      session: null,
      organizations: [] as Array<{ id: string; name: string; slug: string; logo?: string | null }>,
      betaNotice,
      instanceVersion,
    };
  }
  const organizations = (await getAuth().api.listOrganizations({ headers })) ?? [];
  return {
    session: sanitizeSessionForClient(session),
    organizations,
    betaNotice,
    instanceVersion,
  };
});
