import { describe, expect, it } from "vitest";
import { normalizeEnvSource, parseAuthBootEnv, parseEnv, safeParseEnv } from "./env";

describe("normalizeEnvSource", () => {
  it("drops empty string values and keeps real ones", () => {
    expect(
      normalizeEnvSource({
        DATABASE_URL: "postgres://gitzmo:gitzmo@localhost:5432/gitzmo",
        DATABASE_APP_URL: "",
        GITHUB_CLIENT_SECRET: "",
        API_URL: "http://localhost:8787",
        unset: undefined,
      }),
    ).toEqual({
      DATABASE_URL: "postgres://gitzmo:gitzmo@localhost:5432/gitzmo",
      API_URL: "http://localhost:8787",
    });
  });
});

describe("parseEnv empty optional vars", () => {
  it("treats empty optional strings as unset (Compose ${VAR:-} / dotenv)", () => {
    const env = parseEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgres://gitzmo:gitzmo@localhost:5432/gitzmo",
      BETTER_AUTH_SECRET: "ci-boot-check-secret-32chars-min!",
      BETTER_AUTH_URL: "http://localhost:3000",
      DATABASE_APP_URL: "",
      GITHUB_CLIENT_ID: "",
      GITHUB_CLIENT_SECRET: "",
      GITHUB_APP_ID: "",
      GITHUB_APP_PRIVATE_KEY: "",
      GITHUB_WEBHOOK_SECRET: "",
      RESEND_API_KEY: "",
      GITZMO_KEK: "",
      GITZMO_WEBHOOK_INLINE: "",
      API_URL: "",
    });

    expect(env.DATABASE_APP_URL).toBeUndefined();
    expect(env.GITHUB_CLIENT_ID).toBeUndefined();
    expect(env.GITHUB_CLIENT_SECRET).toBeUndefined();
    expect(env.GITHUB_APP_ID).toBeUndefined();
    expect(env.API_URL).toBeUndefined();
    expect(env.GITZMO_KEK).toBeUndefined();
    expect(env.DATABASE_URL).toBe("postgres://gitzmo:gitzmo@localhost:5432/gitzmo");
  });

  it("still rejects invalid non-empty optional values", () => {
    const result = safeParseEnv({
      API_URL: "not-a-url",
      BETTER_AUTH_URL: "also-not-a-url",
    });
    expect(result.success).toBe(false);
  });

  it("boots auth when optional empties are present", () => {
    const env = parseAuthBootEnv({
      DATABASE_URL: "postgres://gitzmo:gitzmo@localhost:5432/gitzmo",
      BETTER_AUTH_SECRET: "ci-boot-check-secret-32chars-min!",
      BETTER_AUTH_URL: "http://localhost:3000",
      GITHUB_CLIENT_ID: "",
      GITHUB_CLIENT_SECRET: "",
      RESEND_API_KEY: "",
      EMAIL_PROVIDER: "console",
    });
    expect(env.DATABASE_URL).toBeTruthy();
    expect(env.GITHUB_CLIENT_SECRET).toBeUndefined();
  });

  it("keeps beta allowlist vars optional and drops empties", () => {
    const env = parseEnv({
      BETA_ALLOWED_GITHUB_LOGINS: "Salman-js",
      BETA_ALLOWED_EMAILS: "",
      BETA_NOTICE_ENABLED: "1",
    });
    expect(env.BETA_ALLOWED_GITHUB_LOGINS).toBe("Salman-js");
    expect(env.BETA_ALLOWED_EMAILS).toBeUndefined();
    expect(env.BETA_NOTICE_ENABLED).toBe("1");
  });

  it("accepts optional update/version vars and drops empties", () => {
    const env = parseEnv({
      GITZMO_VERSION: "0.2.0",
      GITZMO_GIT_SHA: "abc1234",
      GITZMO_BUILD_TIME: "",
      GITZMO_UPDATE_CHECK_ENABLED: "0",
      GITZMO_UPDATER_URL: "http://updater:9090",
      GITZMO_UPDATER_TOKEN: "super-secret-token-32",
    });
    expect(env.GITZMO_VERSION).toBe("0.2.0");
    expect(env.GITZMO_GIT_SHA).toBe("abc1234");
    expect(env.GITZMO_BUILD_TIME).toBeUndefined();
    expect(env.GITZMO_UPDATE_CHECK_ENABLED).toBe("0");
    expect(env.GITZMO_UPDATER_URL).toBe("http://updater:9090");
    expect(env.GITZMO_UPDATER_TOKEN).toBe("super-secret-token-32");
  });
});
