import { type AppRole, type AuthAction, authorize, type Principal } from "./access";
import { parseRoles } from "./owners";

export function principalFromMembership(options: {
  type?: Principal["type"];
  userId: string;
  orgId: string;
  role: string;
}): Principal {
  return {
    type: options.type ?? "user",
    userId: options.userId,
    orgId: options.orgId,
    roles: parseRoles(options.role),
  };
}

export function canManageMembers(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return (
    authorize(principal, { resource: "repo", action: "view" }) &&
    // member create/update/delete comes from Better Auth org statements
    (parseRoles(role).includes("admin") ||
      parseRoles(role).includes("owner") ||
      parseRoles(role).includes("reviewer"))
  );
}

export function canInvite(role: string) {
  const roles = parseRoles(role);
  return roles.some((r) => r === "owner" || r === "admin" || r === "reviewer");
}

export function canChangeRoles(role: string) {
  const roles = parseRoles(role);
  return roles.some((r) => r === "owner" || r === "admin");
}

export function canUpdateOrganization(role: string) {
  const roles = parseRoles(role);
  return roles.some((r) => r === "owner" || r === "admin");
}

export function canConfigureRepos(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "repo", action: "configure" });
}

export function canViewRepos(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "repo", action: "view" });
}

export function canManageAiKey(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "aiKey", action: "manage" });
}

export function canViewAiKey(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "aiKey", action: "view" });
}

export function canConfigureReview(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "review", action: "configure" });
}

export function canViewReview(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "review", action: "view" });
}

export function canViewDiscussion(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "discussion", action: "view" });
}

export function canCommentDiscussion(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "discussion", action: "comment" });
}

export function canViewAnalytics(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "analytics", action: "view" });
}

export function canExportAnalytics(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "analytics", action: "export" });
}

export function canBackfillAnalytics(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "analytics", action: "backfill" });
}

export function canViewTimeline(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "timeline", action: "view" });
}

export function canManageApiKey(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "apiKey", action: "manage" });
}

export function canViewApiKey(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "apiKey", action: "view" });
}

export function canConnectMcp(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "mcp", action: "connect" });
}

export function canExportTimeline(role: string) {
  const principal = principalFromMembership({
    userId: "check",
    orgId: "check",
    role,
  });
  return authorize(principal, { resource: "timeline", action: "export" });
}

/**
 * Instance updates and database settings require an instance admin.
 * Org ownership alone must not grant these powers (users can create orgs freely).
 */
export type InstancePowerContext = {
  isInstanceAdmin: boolean;
};

/** Instance admins can view instance update status. */
export function canViewInstanceUpdates(ctx: InstancePowerContext) {
  return Boolean(ctx.isInstanceAdmin);
}

/** Instance admins can trigger a one-click instance update. */
export function canApplyInstanceUpdate(ctx: InstancePowerContext) {
  return Boolean(ctx.isInstanceAdmin);
}

/** Instance admins can view and update the instance database URL. */
export function canManageDatabaseSettings(ctx: InstancePowerContext) {
  return Boolean(ctx.isInstanceAdmin);
}

export function requireOrgPermission(
  principal: Principal,
  action: AuthAction,
  resourceOrgId: string,
) {
  if (!authorize(principal, action, { orgId: resourceOrgId })) {
    throw new Error(`Forbidden: ${action.resource}:${action.action}`);
  }
}

export const assignableRoles: AppRole[] = ["viewer", "member", "reviewer", "admin", "owner"];

export function assertAssignableRole(role: string): asserts role is AppRole {
  if (!assignableRoles.includes(role as AppRole)) {
    throw new Error(`Unknown role: ${role}`);
  }
}
