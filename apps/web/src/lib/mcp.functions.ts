import {
  canManageApiKey,
  canViewApiKey,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import {
  createOrgApiKey,
  listOrgApiKeys,
  mcpSetupSnippets,
  revokeOrgApiKey,
} from "@gitzmo/mcp";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { hasMcp } from "#/generated/features";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

async function requireSessionMembership(orgId: string) {
  if (!isAuthConfigured()) throw new Error("Auth is not configured");
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new Error("Unauthorized");
  await getAuth().api.setActiveOrganization({
    headers,
    body: { organizationId: orgId },
  });
  const org = await getAuth().api.getFullOrganization({ headers });
  if (!org || org.id !== orgId) throw new Error("Organization not found");
  const membership = org.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  if (!membership) throw new Error("Forbidden");
  return { session, org, membership, headers };
}

function requireMcpEnabled() {
  if (!hasMcp) throw new Error("MCP feature is disabled");
}

function resolveMcpUrl() {
  const apiUrl = process.env.API_URL?.replace(/\/$/, "") || "http://localhost:8787";
  return `${apiUrl}/mcp`;
}

export const getMcpSettings = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    requireMcpEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewApiKey(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: "check",
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "apiKey", action: "view" },
      data.orgId,
    );

    const db = getDb();
    const keys = await listOrgApiKeys({ db, orgId: data.orgId });
    const mcpUrl = resolveMcpUrl();
    return {
      mcpUrl,
      canManage: canManageApiKey(membership.role),
      snippets: mcpSetupSnippets({ mcpUrl }),
      keys: keys.map((key) => ({
        id: key.id,
        name: key.name,
        start: key.start,
        prefix: key.prefix,
        enabled: key.enabled !== false,
        expiresAt: key.expiresAt?.toISOString() ?? null,
        createdAt: key.createdAt.toISOString(),
      })),
    };
  });

export const createMcpApiKey = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; name: string }) => input)
  .handler(async ({ data }) => {
    requireMcpEnabled();
    const { session, membership } = await requireSessionMembership(data.orgId);
    if (!canManageApiKey(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "apiKey", action: "manage" },
      data.orgId,
    );

    const name = data.name.trim();
    if (!name) throw new Error("Name is required");

    const db = getDb();
    const created = await createOrgApiKey({
      db,
      orgId: data.orgId,
      userId: session.user.id,
      name,
    });

    return {
      rawKey: created.rawKey,
      key: {
        id: created.record.id,
        name: created.record.name,
        start: created.record.start,
        prefix: created.record.prefix,
        enabled: true,
        expiresAt: null,
        createdAt: created.record.createdAt.toISOString(),
      },
    };
  });

export const revokeMcpApiKey = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; keyId: string }) => input)
  .handler(async ({ data }) => {
    requireMcpEnabled();
    const { session, membership } = await requireSessionMembership(data.orgId);
    if (!canManageApiKey(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "apiKey", action: "manage" },
      data.orgId,
    );

    const db = getDb();
    const ok = await revokeOrgApiKey({
      db,
      orgId: data.orgId,
      keyId: data.keyId,
    });
    if (!ok) throw new Error("API key not found");
    return { ok: true as const };
  });
