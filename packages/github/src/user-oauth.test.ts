import { describe, expect, it, vi } from "vitest";
import {
  exchangeGitHubUserCode,
  githubAppUserAuthorizeUrl,
  githubConnectRedirectUri,
} from "./user-oauth";

describe("GitHub App user authorization", () => {
  it("builds a user-to-server authorize URL without login scopes", () => {
    expect(
      githubAppUserAuthorizeUrl({
        clientId: "Iv1.example",
        redirectUri: "http://localhost:3000/github/connect/callback",
        state: "signed-state",
      }),
    ).toBe(
      "https://github.com/login/oauth/authorize?client_id=Iv1.example&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fgithub%2Fconnect%2Fcallback&state=signed-state",
    );
    expect(githubConnectRedirectUri("http://localhost:3000/")).toBe(
      "http://localhost:3000/github/connect/callback",
    );
  });

  it("exchanges a code for a short-lived user token", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({ access_token: "ghu_test", expires_in: 28800 }),
    );
    await expect(
      exchangeGitHubUserCode({
        clientId: "id",
        clientSecret: "secret",
        code: "abc",
        redirectUri: "http://localhost:3000/github/connect/callback",
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toEqual({ accessToken: "ghu_test", expiresIn: 28800 });
  });

  it("fails closed when GitHub does not return a token", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ error: "bad_verification_code" }));
    await expect(
      exchangeGitHubUserCode({
        clientId: "id",
        clientSecret: "secret",
        code: "abc",
        redirectUri: "http://localhost:3000/github/connect/callback",
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/GitHub authorization failed/);
  });
});
