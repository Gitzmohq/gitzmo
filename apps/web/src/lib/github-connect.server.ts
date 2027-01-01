import { getAuthBaseURL, hasGitHubOAuth, parseEnv } from "@gitzmo/config";
import {
  clearGithubConnectCookie,
  exchangeGitHubUserCode,
  GITHUB_CONNECT_COOKIE,
  githubAppUserAuthorizeUrl,
  githubConnectRedirectUri,
  readCookieValue,
  sealGithubConnectCookie,
  serializeGithubConnectCookie,
  unsealGithubConnectCookie,
  verifyInstallState,
} from "@gitzmo/github";
import { getAuth, isAuthConfigured } from "./auth.server";
import { completeGithubSetupWithHeaders } from "./github-setup.server";

const CONNECT_TTL_SECONDS = 60 * 15;

function secureCookies(baseURL: string) {
  return baseURL.startsWith("https://");
}

function redirect(location: string, cookie?: string) {
  const headers = new Headers({ Location: location });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

function htmlError(message: string, status = 400) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>GitHub connect</title></head><body><main><h1>Could not connect GitHub</h1><p>${escapeHtml(message)}</p><p><a href="/onboarding">Back to Gitzmo</a></p></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function requireSignedInUser(request: Request) {
  if (!isAuthConfigured()) {
    throw new Error("Auth is not configured");
  }
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    throw new Error("Sign in with email and password before connecting GitHub");
  }
  return session;
}

function requireConnectSecrets() {
  const env = parseEnv(process.env);
  if (!env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET required");
  if (!hasGitHubOAuth(env)) {
    throw new Error(
      "Connect GitHub requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET for installation ownership checks",
    );
  }
  return {
    env,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: getAuthBaseURL(env),
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
  };
}

function readConnectCookie(request: Request, secret: string) {
  const sealed = readCookieValue(request.headers.get("cookie"), GITHUB_CONNECT_COOKIE);
  return sealed ? unsealGithubConnectCookie(sealed, secret) : null;
}

function writeConnectCookie(
  secret: string,
  baseURL: string,
  payload: {
    userId: string;
    state: string;
    installationId?: string;
    setupAction?: string;
    accessToken?: string;
  },
) {
  const sealed = sealGithubConnectCookie(
    { ...payload, exp: Math.floor(Date.now() / 1000) + CONNECT_TTL_SECONDS },
    secret,
  );
  return serializeGithubConnectCookie({
    value: sealed,
    maxAgeSeconds: CONNECT_TTL_SECONDS,
    secure: secureCookies(baseURL),
  });
}

export async function handleGithubSetupRequest(request: Request) {
  try {
    const url = new URL(request.url);
    const installationId =
      url.searchParams.get("installation_id") ?? url.searchParams.get("installationId");
    const state = url.searchParams.get("state");
    const setupAction = url.searchParams.get("setup_action");
    if (!installationId || !state) {
      return redirect("/");
    }

    const session = await requireSignedInUser(request);
    const { secret, baseURL, clientId } = requireConnectSecrets();
    const payload = verifyInstallState(state, secret);
    if (!payload || payload.userId !== session.user.id) {
      return htmlError("Invalid or expired install state", 400);
    }

    const connect = readConnectCookie(request, secret);
    const tokenReady =
      connect &&
      connect.userId === session.user.id &&
      connect.state === state &&
      Boolean(connect.accessToken);

    if (!tokenReady) {
      const cookie = writeConnectCookie(secret, baseURL, {
        userId: session.user.id,
        state,
        installationId,
        setupAction: setupAction ?? undefined,
      });
      return redirect(
        githubAppUserAuthorizeUrl({
          clientId,
          redirectUri: githubConnectRedirectUri(baseURL),
          state,
        }),
        cookie,
      );
    }

    const result = await completeGithubSetupWithHeaders(request.headers, {
      installationId,
      setupAction,
      state,
    });
    const clear = clearGithubConnectCookie(secureCookies(baseURL));
    if (result.orgSlug) {
      return redirect(`/${result.orgSlug}/settings/connections?linked=1`, clear);
    }
    return redirect("/onboarding", clear);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Connect failed";
    if (message === "Unauthorized" || /sign in/i.test(message)) {
      return redirect("/sign-in?redirect=/setup");
    }
    return htmlError(message);
  }
}

export async function handleGithubConnectCallback(request: Request) {
  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const installationId = url.searchParams.get("installation_id");
    const setupAction = url.searchParams.get("setup_action");
    if (!code || !state) {
      return htmlError("GitHub authorization did not return a code", 400);
    }

    const session = await requireSignedInUser(request);
    const { secret, baseURL, clientId, clientSecret } = requireConnectSecrets();
    const payload = verifyInstallState(state, secret);
    if (!payload || payload.userId !== session.user.id) {
      return htmlError("Invalid or expired install state", 400);
    }

    const pending = readConnectCookie(request, secret);
    const resolvedInstallationId = installationId ?? pending?.installationId;
    const resolvedSetupAction = setupAction ?? pending?.setupAction;
    if (!resolvedInstallationId) {
      return htmlError("GitHub installation id is missing. Start Connect GitHub again.", 400);
    }

    const exchanged = await exchangeGitHubUserCode({
      clientId,
      clientSecret,
      code,
      redirectUri: githubConnectRedirectUri(baseURL),
    });

    const cookie = writeConnectCookie(secret, baseURL, {
      userId: session.user.id,
      state,
      installationId: resolvedInstallationId,
      setupAction: resolvedSetupAction ?? undefined,
      accessToken: exchanged.accessToken,
    });

    const setup = new URL("/setup", baseURL);
    setup.searchParams.set("installation_id", resolvedInstallationId);
    setup.searchParams.set("state", state);
    if (resolvedSetupAction) setup.searchParams.set("setup_action", resolvedSetupAction);
    return redirect(`${setup.pathname}${setup.search}`, cookie);
  } catch (error) {
    const message = error instanceof Error ? error.message : "GitHub authorization failed";
    if (message === "Unauthorized" || /sign in/i.test(message)) {
      return redirect("/sign-in?redirect=/setup");
    }
    return htmlError(message);
  }
}
