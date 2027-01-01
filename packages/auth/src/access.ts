import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from "better-auth/plugins/organization/access";

/**
 * Five app roles: viewer, member, reviewer, admin, owner.
 * Extends Better Auth organization defaults with Gitzmo resources.
 */
export const statement = {
  ...defaultStatements,
  repo: ["view", "configure"],
  review: ["view", "trigger", "configure"],
  discussion: ["view", "comment"],
  changelog: ["view", "generate", "publish", "edit"],
  ci: ["view", "explain"],
  analytics: ["view", "export", "backfill"],
  timeline: ["view", "export"],
  aiKey: ["view", "manage", "use"],
  audit: ["view", "export"],
  apiKey: ["view", "manage"],
  mcp: ["connect"],
} as const;

export const ac = createAccessControl(statement);

export const viewer = ac.newRole({
  ...memberAc.statements,
  repo: ["view"],
  review: ["view"],
  discussion: ["view", "comment"],
  changelog: ["view"],
  ci: ["view"],
  analytics: ["view"],
  timeline: ["view", "export"],
  mcp: ["connect"],
});

export const member = ac.newRole({
  ...memberAc.statements,
  repo: ["view"],
  review: ["view"],
  discussion: ["view", "comment"],
  changelog: ["view"],
  ci: ["view", "explain"],
  analytics: ["view", "export"],
  timeline: ["view", "export"],
  aiKey: ["use"],
  mcp: ["connect"],
});

export const reviewer = ac.newRole({
  ...memberAc.statements,
  invitation: ["create"],
  repo: ["view"],
  review: ["view", "trigger"],
  discussion: ["view", "comment"],
  changelog: ["view", "generate", "edit"],
  ci: ["view", "explain"],
  analytics: ["view", "export"],
  timeline: ["view", "export"],
  aiKey: ["use"],
  mcp: ["connect"],
});

export const admin = ac.newRole({
  ...adminAc.statements,
  repo: ["view", "configure"],
  review: ["view", "trigger", "configure"],
  discussion: ["view", "comment"],
  changelog: ["view", "generate", "publish", "edit"],
  ci: ["view", "explain"],
  analytics: ["view", "export", "backfill"],
  timeline: ["view", "export"],
  aiKey: ["view", "manage", "use"],
  audit: ["view"],
  apiKey: ["view", "manage"],
  mcp: ["connect"],
});

export const owner = ac.newRole({
  ...ownerAc.statements,
  repo: ["view", "configure"],
  review: ["view", "trigger", "configure"],
  discussion: ["view", "comment"],
  changelog: ["view", "generate", "publish", "edit"],
  ci: ["view", "explain"],
  analytics: ["view", "export", "backfill"],
  timeline: ["view", "export"],
  aiKey: ["view", "manage", "use"],
  audit: ["view", "export"],
  apiKey: ["view", "manage"],
  mcp: ["connect"],
});

export const roles = {
  viewer,
  member,
  reviewer,
  admin,
  owner,
} as const;

export type AppRole = keyof typeof roles;

export type AuthAction =
  | { resource: "repo"; action: "view" | "configure" }
  | { resource: "review"; action: "view" | "trigger" | "configure" }
  | { resource: "discussion"; action: "view" | "comment" }
  | { resource: "changelog"; action: "view" | "generate" | "publish" | "edit" }
  | { resource: "ci"; action: "view" | "explain" }
  | { resource: "analytics"; action: "view" | "export" | "backfill" }
  | { resource: "timeline"; action: "view" | "export" }
  | { resource: "aiKey"; action: "view" | "manage" | "use" }
  | { resource: "audit"; action: "view" | "export" }
  | { resource: "apiKey"; action: "view" | "manage" }
  | { resource: "mcp"; action: "connect" };

export type Principal = {
  type: "user" | "apiKey" | "oauth" | "system";
  userId?: string;
  orgId: string;
  roles: AppRole[];
};

export function authorize(
  principal: Principal,
  action: AuthAction,
  _resource?: { orgId: string },
): boolean {
  if (_resource && _resource.orgId !== principal.orgId) {
    return false;
  }

  if (principal.type === "system") {
    return true;
  }

  for (const roleName of principal.roles) {
    const role = roles[roleName];
    if (!role) continue;
    const statements = role.statements as Record<string, readonly string[] | undefined>;
    const allowed = statements[action.resource];
    if (allowed?.includes(action.action)) {
      return true;
    }
  }

  return false;
}
