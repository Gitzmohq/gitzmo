import { describe, expect, it } from "vitest";
import { assertNotLastOwner, countOwners, memberHasOwnerRole } from "./owners";

describe("last-owner protection", () => {
  it("counts owners including multi-role strings", () => {
    expect(countOwners([{ role: "owner" }, { role: "admin" }, { role: "owner,admin" }])).toBe(2);
    expect(memberHasOwnerRole("admin,owner")).toBe(true);
  });

  it("blocks removing the last owner", () => {
    expect(() =>
      assertNotLastOwner({
        targetMemberRole: "owner",
        ownerCount: 1,
        action: "remove",
      }),
    ).toThrow(/last owner/i);
  });

  it("blocks demoting the last owner", () => {
    expect(() =>
      assertNotLastOwner({
        targetMemberRole: "owner",
        nextRole: "admin",
        ownerCount: 1,
        action: "update-role",
      }),
    ).toThrow(/last owner/i);
  });

  it("allows demoting when another owner remains", () => {
    expect(() =>
      assertNotLastOwner({
        targetMemberRole: "owner",
        nextRole: "admin",
        ownerCount: 2,
        action: "update-role",
      }),
    ).not.toThrow();
  });
});
