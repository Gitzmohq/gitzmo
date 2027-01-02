import { describe, expect, it } from "vitest";
import { gitAuthEnv } from "./clone";

describe("gitAuthEnv", () => {
  it("uses Basic x-access-token auth via http.extraHeader", () => {
    const token = "ghs_test_installation_token";
    const env = gitAuthEnv(token);

    expect(env.GIT_TERMINAL_PROMPT).toBe("0");
    expect(env.GIT_CONFIG_KEY_0).toBe("http.extraHeader");
    expect(env.GIT_CONFIG_VALUE_0).toBe(
      `AUTHORIZATION: Basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`,
    );
    expect(env.GIT_CONFIG_VALUE_0?.toLowerCase()).not.toContain("bearer");
    expect(JSON.stringify(env)).not.toContain(token);
  });

  it("keeps the token out of clone-style URL fields", () => {
    const env = gitAuthEnv("secret-token-value");
    for (const [key, value] of Object.entries(env)) {
      if (typeof value !== "string") continue;
      if (key === "GIT_CONFIG_VALUE_0") {
        expect(value).toMatch(/^AUTHORIZATION: Basic [A-Za-z0-9+/=]+$/);
        expect(value).not.toContain("secret-token-value");
        continue;
      }
      expect(value).not.toContain("secret-token-value");
      expect(value).not.toMatch(/x-access-token:secret/);
    }
  });
});
