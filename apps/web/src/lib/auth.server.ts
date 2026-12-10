import { createAuth } from "@gitzmo/auth";
import { type Env, getAuthBaseURL, hasGitHubOAuth, parseEnv } from "@gitzmo/config";
import { createDb } from "@gitzmo/db";
import { createEmailSender } from "@gitzmo/email";
import { createRedactingAuthLogHandler } from "@gitzmo/observability";

let cached:
  | {
      auth: ReturnType<typeof createAuth>;
      env: Env;
      githubConfigured: boolean;
    }
  | undefined;

export function getAuthContext() {
  if (cached) return cached;

  const env = parseEnv(process.env);
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET) {
    throw new Error(
      "Auth is not configured. Set DATABASE_URL and BETTER_AUTH_SECRET (and BETTER_AUTH_URL or APP_URL).",
    );
  }

  const baseURL = getAuthBaseURL(env);
  const email = createEmailSender({
    provider: env.EMAIL_PROVIDER,
    from: env.EMAIL_FROM,
    resendApiKey: env.RESEND_API_KEY,
  });
  const githubConfigured = hasGitHubOAuth(env);
  const db = createDb(env.DATABASE_URL);
  const auth = createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    email,
    github: githubConfigured
      ? {
          clientId: env.GITHUB_CLIENT_ID,
          clientSecret: env.GITHUB_CLIENT_SECRET,
        }
      : undefined,
    trustedOrigins: [baseURL],
    betaAllowlist: {
      githubLogins: env.BETA_ALLOWED_GITHUB_LOGINS,
      emails: env.BETA_ALLOWED_EMAILS,
    },
    logger: {
      level: "warn",
      log: createRedactingAuthLogHandler("auth"),
    },
  });

  cached = { auth, env, githubConfigured };
  return cached;
}

export function getAuth() {
  return getAuthContext().auth;
}

export function isGitHubOAuthConfigured() {
  try {
    return getAuthContext().githubConfigured;
  } catch {
    return hasGitHubOAuth(parseEnv(process.env));
  }
}

export function isAuthConfigured() {
  const env = parseEnv(process.env);
  return Boolean(env.DATABASE_URL && env.BETTER_AUTH_SECRET && getAuthBaseURL(env));
}
