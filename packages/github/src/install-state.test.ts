import { describe, expect, it } from "vitest";
import { createInstallState, githubAppInstallUrl, verifyInstallState } from "./install-state";

const secret = "better-auth-secret-at-least-32-chars!!";

describe("install state", () => {
  it("round-trips a signed state", () => {
    const { state, nonce, expiresAt } = createInstallState(
      { orgId: "org_1", userId: "user_1", ttlSeconds: 120 },
      secret,
    );
    const payload = verifyInstallState(state, secret);
    expect(payload).toEqual({
      orgId: "org_1",
      userId: "user_1",
      nonce,
      exp: Math.floor(expiresAt.getTime() / 1000),
    });
  });

  it("rejects tampered and expired state", () => {
    const { state } = createInstallState({ orgId: "org_1", userId: "user_1" }, secret);
    expect(verifyInstallState(`${state}x`, secret)).toBeNull();
    expect(verifyInstallState(state, "wrong-secret-wrong-secret-wrong!!")).toBeNull();

    const expired = createInstallState({ orgId: "org_1", userId: "user_1", ttlSeconds: 1 }, secret);
    expect(
      verifyInstallState(expired.state, secret, Math.floor(Date.now() / 1000) + 10),
    ).toBeNull();
  });

  it("builds the Gitzmo Bot install URL", () => {
    expect(githubAppInstallUrl({ appSlug: "gitzmo-bot", state: "abc" })).toBe(
      "https://github.com/apps/gitzmo-bot/installations/new?state=abc",
    );
  });
});
