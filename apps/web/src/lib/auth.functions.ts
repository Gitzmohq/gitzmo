import { isBetaNoticeEnabled } from "@gitzmo/auth";
import { parseEnv } from "@gitzmo/config";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getAuth, isAuthConfigured, needsFirstUserSetup } from "./auth.server";
import { sanitizeSessionForClient } from "./sanitize-session";

export const getSession = createServerFn({ method: "GET" }).handler(async () => {
  if (!isAuthConfigured()) return null;
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  return sanitizeSessionForClient(session);
});

export const getAuthStatus = createServerFn({ method: "GET" }).handler(async () => {
  const env = parseEnv(process.env);
  const configured = isAuthConfigured();
  return {
    configured,
    needsSetup: configured ? await needsFirstUserSetup() : false,
    betaNotice: isBetaNoticeEnabled(env.BETA_NOTICE_ENABLED),
  };
});

export type SessionPayload = Awaited<ReturnType<typeof getSession>>;
