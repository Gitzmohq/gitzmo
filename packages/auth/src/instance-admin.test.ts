import { describe, expect, it } from "vitest";
import { parseInstanceAdminEmails, resolveIsInstanceAdmin } from "./instance-admin";

describe("instance admin", () => {
  it("parses INSTANCE_ADMIN_EMAILS", () => {
    expect([...parseInstanceAdminEmails("Ada@Example.com, bob@x.y")].sort()).toEqual([
      "ada@example.com",
      "bob@x.y",
    ]);
  });

  it("honors the isInstanceAdmin flag", () => {
    expect(resolveIsInstanceAdmin({ email: "a@b.c", isInstanceAdmin: true }, {})).toBe(true);
    expect(resolveIsInstanceAdmin({ email: "a@b.c", isInstanceAdmin: false }, {})).toBe(false);
  });

  it("honors INSTANCE_ADMIN_EMAILS even without the flag", () => {
    expect(
      resolveIsInstanceAdmin(
        { email: "Owner@Example.com", isInstanceAdmin: false },
        { INSTANCE_ADMIN_EMAILS: "owner@example.com" },
      ),
    ).toBe(true);
    expect(
      resolveIsInstanceAdmin(
        { email: "other@example.com", isInstanceAdmin: false },
        { INSTANCE_ADMIN_EMAILS: "owner@example.com" },
      ),
    ).toBe(false);
  });
});
