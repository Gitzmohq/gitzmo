import { describe, expect, it } from "vitest";
import {
  assertIdentityAllowed,
  BETA_PRIVATE_ERROR,
  BETA_PRIVATE_MESSAGE,
  betaRejectionResult,
  isAllowlistActive,
  isBetaNoticeEnabled,
  isIdentityAllowed,
  parseAllowlistList,
  parseBetaAllowlist,
} from "./beta-access";

describe("parseAllowlistList", () => {
  it("returns empty set for unset/blank values", () => {
    expect(parseAllowlistList(undefined).size).toBe(0);
    expect(parseAllowlistList(null).size).toBe(0);
    expect(parseAllowlistList("").size).toBe(0);
    expect(parseAllowlistList("  ,  ").size).toBe(0);
  });

  it("splits on commas and whitespace and lowercases", () => {
    expect([...parseAllowlistList("Salman-js, Alice ,BOB")].sort()).toEqual([
      "alice",
      "bob",
      "salman-js",
    ]);
    expect([...parseAllowlistList("a@example.com\nb@example.com")].sort()).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
  });
});

describe("isAllowlistActive / isIdentityAllowed", () => {
  it("stays fully open when no allowlist entries are configured", () => {
    const allowlist = parseBetaAllowlist({});
    expect(isAllowlistActive(allowlist)).toBe(false);
    expect(
      isIdentityAllowed(
        { email: "anyone@example.com", emailVerified: false, githubLogin: "stranger" },
        allowlist,
      ),
    ).toBe(true);
  });

  it("allows GitHub logins case-insensitively", () => {
    const allowlist = parseBetaAllowlist({ githubLogins: "Salman-js" });
    expect(isAllowlistActive(allowlist)).toBe(true);
    expect(isIdentityAllowed({ githubLogin: "salman-js", emailVerified: false }, allowlist)).toBe(
      true,
    );
    expect(
      isIdentityAllowed(
        { githubLogin: "SALMAN-JS", email: "x@y.z", emailVerified: true },
        allowlist,
      ),
    ).toBe(true);
    expect(isIdentityAllowed({ githubLogin: "other-user" }, allowlist)).toBe(false);
  });

  it("allows verified emails only", () => {
    const allowlist = parseBetaAllowlist({ emails: "Owner@Example.COM" });
    expect(isIdentityAllowed({ email: "owner@example.com", emailVerified: true }, allowlist)).toBe(
      true,
    );
    expect(isIdentityAllowed({ email: "owner@example.com", emailVerified: false }, allowlist)).toBe(
      false,
    );
    expect(isIdentityAllowed({ email: "other@example.com", emailVerified: true }, allowlist)).toBe(
      false,
    );
  });

  it("allows either github login or verified email when both lists are set", () => {
    const allowlist = parseBetaAllowlist({
      githubLogins: "Salman-js",
      emails: "friend@example.com",
    });
    expect(isIdentityAllowed({ githubLogin: "Salman-js" }, allowlist)).toBe(true);
    expect(isIdentityAllowed({ email: "friend@example.com", emailVerified: true }, allowlist)).toBe(
      true,
    );
    expect(
      isIdentityAllowed(
        { githubLogin: "nope", email: "friend@example.com", emailVerified: false },
        allowlist,
      ),
    ).toBe(false);
  });

  it("rejects when allowlist is active but identity has no matching signals", () => {
    const allowlist = parseBetaAllowlist({ githubLogins: "Salman-js" });
    expect(isIdentityAllowed({ email: "a@b.c", emailVerified: true }, allowlist)).toBe(false);
    expect(isIdentityAllowed({}, allowlist)).toBe(false);
  });
});

describe("assertIdentityAllowed / betaRejectionResult", () => {
  it("throws the friendly private-beta message", () => {
    const allowlist = parseBetaAllowlist({ githubLogins: "Salman-js" });
    expect(() => assertIdentityAllowed({ githubLogin: "nope" }, allowlist)).toThrow(
      BETA_PRIVATE_MESSAGE,
    );
  });

  it("returns a stable rejection payload for Better Auth", () => {
    expect(betaRejectionResult()).toEqual({
      error: BETA_PRIVATE_ERROR,
      errorDescription: BETA_PRIVATE_MESSAGE,
    });
  });
});

describe("isBetaNoticeEnabled", () => {
  it("treats common truthy flags as enabled", () => {
    expect(isBetaNoticeEnabled(undefined)).toBe(false);
    expect(isBetaNoticeEnabled("")).toBe(false);
    expect(isBetaNoticeEnabled("0")).toBe(false);
    expect(isBetaNoticeEnabled("false")).toBe(false);
    expect(isBetaNoticeEnabled("1")).toBe(true);
    expect(isBetaNoticeEnabled("true")).toBe(true);
    expect(isBetaNoticeEnabled("YES")).toBe(true);
    expect(isBetaNoticeEnabled("on")).toBe(true);
  });
});
