import { createAuth, isFirstUserSetup } from "@gitzmo/auth";
import { type Env, getAuthBaseURL, parseEnv } from "@gitzmo/config";
import { createDb, onDbPoolEvent } from "@gitzmo/db";
import { createEmailSender } from "@gitzmo/email";
import { createRedactingAuthLogHandler } from "@gitzmo/observability";

let cached:
  | {
      auth: ReturnType<typeof createAuth>;
      env: Env;
      db: ReturnType<typeof createDb>;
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
  const db = createDb(env.DATABASE_URL, {
    connect_timeout: 10,
    idle_timeout: 20,
    keep_alive: 30,
  });
  onDbPoolEvent(db, "error", () => {});
  const auth = createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    baseURL,
    email,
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

  cached = { auth, env, db };
  return cached;
}

export function getAuth() {
  return getAuthContext().auth;
}

export function getAuthDb() {
  return getAuthContext().db;
}

export async function needsFirstUserSetup() {
  if (!isAuthConfigured()) return false;
  try {
    return await isFirstUserSetup(getAuthDb());
  } catch {
    return false;
  }
}

export function isAuthConfigured() {
  const env = parseEnv(process.env);
  return Boolean(env.DATABASE_URL && env.BETTER_AUTH_SECRET && getAuthBaseURL(env));
}
