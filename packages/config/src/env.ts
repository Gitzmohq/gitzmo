import { z } from "zod";

const nodeEnv = z.enum(["development", "test", "production"]).default("development");

/**
 * Compose `${VAR:-}` and dotenv often set optional keys to "".
 * Drop empties so `.optional()` / `.default()` behave as "unset".
 */
export function normalizeEnvSource(
  source: NodeJS.ProcessEnv | Record<string, string | undefined>,
): Record<string, string | undefined> {
  const normalized: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value === "") continue;
    normalized[key] = value;
  }
  return normalized;
}

/** Base env — secrets stay optional so unit tests boot without GitHub/Resend keys. */
export const envSchema = z.object({
  NODE_ENV: nodeEnv,
  SERVICE: z.enum(["web", "api", "worker", "migrate", "all"]).default("all"),
  DATABASE_URL: z.string().min(1).optional(),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  BETTER_AUTH_URL: z.string().url().optional(),
  APP_URL: z.string().url().optional(),
  GITHUB_CLIENT_ID: z.string().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
  GITHUB_APP_ID: z.string().optional(),
  GITHUB_APP_PRIVATE_KEY: z.string().optional(),
  GITHUB_WEBHOOK_SECRET: z.string().optional(),
  /** Public GitHub App slug used in install URLs (default gitzmo-bot). */
  GITHUB_APP_SLUG: z.string().default("gitzmo-bot"),
  /** Optional least-privilege DB URL that uses the gitzmo_app role. */
  DATABASE_APP_URL: z.string().min(1).optional(),
  GITZMO_WEBHOOK_INLINE: z.string().optional(),
  API_URL: z.string().url().optional(),
  EMAIL_PROVIDER: z.enum(["console", "resend"]).default("console"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("Gitzmo <noreply@localhost>"),
  GITZMO_KEK: z.string().optional(),
  GITZMO_KEK_ID: z.string().optional(),
  PORT: z.coerce.number().int().positive().optional(),
  /**
   * Optional private-beta allowlist (comma/whitespace-separated GitHub logins).
   * When unset/empty with BETA_ALLOWED_EMAILS also empty, sign-in stays open.
   */
  BETA_ALLOWED_GITHUB_LOGINS: z.string().optional(),
  /** Optional private-beta allowlist of emails (verified emails only). */
  BETA_ALLOWED_EMAILS: z.string().optional(),
  /** Show an invite-only beta notice in the web UI when truthy (1/true/yes/on). */
  BETA_NOTICE_ENABLED: z.string().optional(),
  /** Package/semver version baked at image build time. */
  GITZMO_VERSION: z.string().optional(),
  /** Git commit SHA baked at image build time. */
  GITZMO_GIT_SHA: z.string().optional(),
  /** ISO build timestamp baked at image build time. */
  GITZMO_BUILD_TIME: z.string().optional(),
  /** Upstream GitHub repo for update checks (owner/name). Default Gitzmohq/gitzmo. */
  GITZMO_GITHUB_REPO: z.string().optional(),
  /** Branch tracked for updates. Default main. */
  GITZMO_GITHUB_REF: z.string().optional(),
  /**
   * Periodic GitHub update checks (default on). Set 0/false/off to disable.
   * Owners/admins can still open Settings → Updates; Check now stays off when disabled.
   */
  GITZMO_UPDATE_CHECK_ENABLED: z.string().optional(),
  /** Cache TTL for update checks in ms (default 6h, minimum 1m). */
  GITZMO_UPDATE_CHECK_INTERVAL_MS: z.string().optional(),
  /** Internal URL for the optional updater sidecar (e.g. http://updater:9090). */
  GITZMO_UPDATER_URL: z.string().url().optional(),
  /** Shared secret between web and the updater sidecar. */
  GITZMO_UPDATER_TOKEN: z.string().min(16).optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Auth host requires DB + secret + public URL. GitHub OAuth is not used for sign-in. */
export const authBootSchema = envSchema
  .pick({
    NODE_ENV: true,
    DATABASE_URL: true,
    BETTER_AUTH_SECRET: true,
    BETTER_AUTH_URL: true,
    APP_URL: true,
    GITHUB_CLIENT_ID: true,
    GITHUB_CLIENT_SECRET: true,
    EMAIL_PROVIDER: true,
    RESEND_API_KEY: true,
    EMAIL_FROM: true,
  })
  .superRefine((value, ctx) => {
    if (!value.DATABASE_URL) {
      ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "Required to boot auth" });
    }
    if (!value.BETTER_AUTH_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["BETTER_AUTH_SECRET"],
        message: "Required (min 32 chars)",
      });
    }
    const baseURL = value.BETTER_AUTH_URL ?? value.APP_URL;
    if (!baseURL) {
      ctx.addIssue({
        code: "custom",
        path: ["BETTER_AUTH_URL"],
        message: "BETTER_AUTH_URL or APP_URL is required",
      });
    }
    if (value.EMAIL_PROVIDER === "resend" && !value.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "Required when EMAIL_PROVIDER=resend",
      });
    }
  });

export type AuthBootEnv = z.infer<typeof authBootSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return envSchema.parse(normalizeEnvSource(source));
}

export function safeParseEnv(source: NodeJS.ProcessEnv = process.env) {
  return envSchema.safeParse(normalizeEnvSource(source));
}

export function parseAuthBootEnv(source: NodeJS.ProcessEnv = process.env): AuthBootEnv {
  return authBootSchema.parse(normalizeEnvSource(source));
}

export function getAuthBaseURL(env: Pick<Env, "BETTER_AUTH_URL" | "APP_URL">) {
  return env.BETTER_AUTH_URL ?? env.APP_URL ?? "http://localhost:3000";
}

export function hasGitHubOAuth(
  env: Pick<Env, "GITHUB_CLIENT_ID" | "GITHUB_CLIENT_SECRET">,
): env is { GITHUB_CLIENT_ID: string; GITHUB_CLIENT_SECRET: string } {
  return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
}

export function getBetaAccessEnv(
  env: Pick<Env, "BETA_ALLOWED_GITHUB_LOGINS" | "BETA_ALLOWED_EMAILS" | "BETA_NOTICE_ENABLED">,
) {
  return {
    githubLogins: env.BETA_ALLOWED_GITHUB_LOGINS,
    emails: env.BETA_ALLOWED_EMAILS,
    noticeEnabled: env.BETA_NOTICE_ENABLED,
  };
}
