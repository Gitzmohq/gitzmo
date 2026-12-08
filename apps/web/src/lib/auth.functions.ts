import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getAuth, isAuthConfigured, isGitHubOAuthConfigured } from "./auth.server";

export const getSession = createServerFn({ method: "GET" }).handler(async () => {
  if (!isAuthConfigured()) return null;
  const headers = getRequestHeaders();
  return getAuth().api.getSession({ headers });
});

export const getAuthStatus = createServerFn({ method: "GET" }).handler(async () => {
  return {
    configured: isAuthConfigured(),
    githubOAuth: isGitHubOAuthConfigured(),
  };
});

export type SessionPayload = Awaited<ReturnType<typeof getSession>>;
