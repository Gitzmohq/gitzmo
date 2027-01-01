import { describe, expect, it } from "vitest";
import {
  assertUserCanAdministerInstallation,
  GITHUB_CONNECT_ADMIN_REQUIRED,
  GITHUB_CONNECT_AUTH_REQUIRED,
} from "./connect-ownership";

describe("installation ownership check", () => {
  it("fails closed when the connect flow has no user token", async () => {
    await expect(
      assertUserCanAdministerInstallation({
        userAccessToken: null,
        installationId: "99",
      }),
    ).rejects.toThrow(GITHUB_CONNECT_AUTH_REQUIRED);
  });

  it("rejects installations the GitHub user cannot administer", async () => {
    await expect(
      assertUserCanAdministerInstallation({
        userAccessToken: "ghu_other",
        installationId: "99",
        check: async () => ({ ok: false }),
      }),
    ).rejects.toThrow(GITHUB_CONNECT_ADMIN_REQUIRED);
  });

  it("fails closed when the GitHub admin lookup errors", async () => {
    await expect(
      assertUserCanAdministerInstallation({
        userAccessToken: "ghu_ok",
        installationId: "99",
        check: async () => {
          throw new Error("network");
        },
      }),
    ).rejects.toThrow(GITHUB_CONNECT_AUTH_REQUIRED);
  });

  it("allows an installation the GitHub user can administer", async () => {
    await expect(
      assertUserCanAdministerInstallation({
        userAccessToken: "ghu_ok",
        installationId: "99",
        check: async () => ({
          ok: true,
          accountLogin: "acme",
          accountType: "Organization",
          accountId: "1",
        }),
      }),
    ).resolves.toEqual({
      accountLogin: "acme",
      accountType: "Organization",
      accountId: "1",
    });
  });
});
