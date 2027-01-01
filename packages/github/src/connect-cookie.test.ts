import { describe, expect, it } from "vitest";
import {
  readCookieValue,
  sealGithubConnectCookie,
  unsealGithubConnectCookie,
} from "./connect-cookie";

const secret = "better-auth-secret-at-least-32-chars!!";

describe("GitHub connect cookie", () => {
  it("round-trips a sealed payload and rejects tampering", () => {
    const sealed = sealGithubConnectCookie(
      {
        userId: "user_1",
        state: "state_1",
        installationId: "42",
        accessToken: "ghu_secret",
        exp: Math.floor(Date.now() / 1000) + 600,
      },
      secret,
    );
    expect(unsealGithubConnectCookie(sealed, secret)).toMatchObject({
      userId: "user_1",
      installationId: "42",
      accessToken: "ghu_secret",
    });
    expect(unsealGithubConnectCookie(`${sealed}x`, secret)).toBeNull();
    expect(unsealGithubConnectCookie(sealed, "wrong-secret-wrong-secret-wrong!!")).toBeNull();
  });

  it("rejects expired cookies", () => {
    const sealed = sealGithubConnectCookie({ userId: "user_1", state: "state_1", exp: 10 }, secret);
    expect(unsealGithubConnectCookie(sealed, secret, 11)).toBeNull();
  });

  it("reads a named cookie from a header", () => {
    expect(readCookieValue("a=1; gitzmo_gh_connect=abc%2Fdef; b=2", "gitzmo_gh_connect")).toBe(
      "abc/def",
    );
  });
});
