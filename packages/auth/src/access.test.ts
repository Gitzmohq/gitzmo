import { describe, expect, it } from "vitest";
import { type AppRole, type AuthAction, authorize } from "./access";
import {
  canApplyInstanceUpdate,
  canChangeRoles,
  canInvite,
  canManageDatabaseSettings,
  canUpdateOrganization,
  canViewInstanceUpdates,
  principalFromMembership,
} from "./permissions";

const matrix: Array<{
  role: AppRole;
  action: AuthAction;
  allowed: boolean;
}> = [
  { role: "viewer", action: { resource: "repo", action: "view" }, allowed: true },
  { role: "viewer", action: { resource: "review", action: "trigger" }, allowed: false },
  { role: "viewer", action: { resource: "discussion", action: "view" }, allowed: true },
  { role: "viewer", action: { resource: "discussion", action: "comment" }, allowed: true },
  { role: "viewer", action: { resource: "analytics", action: "view" }, allowed: true },
  { role: "viewer", action: { resource: "analytics", action: "backfill" }, allowed: false },
  { role: "member", action: { resource: "ci", action: "explain" }, allowed: true },
  { role: "member", action: { resource: "aiKey", action: "manage" }, allowed: false },
  { role: "member", action: { resource: "timeline", action: "export" }, allowed: true },
  { role: "member", action: { resource: "discussion", action: "comment" }, allowed: true },
  { role: "reviewer", action: { resource: "review", action: "trigger" }, allowed: true },
  { role: "reviewer", action: { resource: "changelog", action: "publish" }, allowed: false },
  { role: "admin", action: { resource: "aiKey", action: "manage" }, allowed: true },
  { role: "admin", action: { resource: "analytics", action: "backfill" }, allowed: true },
  { role: "admin", action: { resource: "audit", action: "export" }, allowed: false },
  { role: "owner", action: { resource: "audit", action: "export" }, allowed: true },
  { role: "owner", action: { resource: "changelog", action: "publish" }, allowed: true },
];

describe("access-control matrix", () => {
  for (const row of matrix) {
    it(`${row.role} ${row.allowed ? "can" : "cannot"} ${row.action.resource}:${row.action.action}`, () => {
      const principal = principalFromMembership({
        userId: "u1",
        orgId: "org_a",
        role: row.role,
      });
      expect(authorize(principal, row.action, { orgId: "org_a" })).toBe(row.allowed);
    });
  }

  it("denies cross-org checks", () => {
    const principal = principalFromMembership({
      userId: "u1",
      orgId: "org_a",
      role: "owner",
    });
    expect(authorize(principal, { resource: "repo", action: "view" }, { orgId: "org_b" })).toBe(
      false,
    );
  });

  it("maps invite and role-change helpers", () => {
    expect(canInvite("viewer")).toBe(false);
    expect(canInvite("reviewer")).toBe(true);
    expect(canChangeRoles("member")).toBe(false);
    expect(canChangeRoles("admin")).toBe(true);
    expect(canUpdateOrganization("owner")).toBe(true);
  });

  it("maps instance update helpers", () => {
    expect(canViewInstanceUpdates("member")).toBe(false);
    expect(canViewInstanceUpdates("admin")).toBe(true);
    expect(canViewInstanceUpdates("owner")).toBe(true);
    expect(canApplyInstanceUpdate("admin")).toBe(false);
    expect(canApplyInstanceUpdate("owner")).toBe(true);
  });

  it("maps database settings helpers (admins only)", () => {
    expect(canManageDatabaseSettings("member")).toBe(false);
    expect(canManageDatabaseSettings("reviewer")).toBe(false);
    expect(canManageDatabaseSettings("admin")).toBe(true);
    expect(canManageDatabaseSettings("owner")).toBe(true);
  });
});
