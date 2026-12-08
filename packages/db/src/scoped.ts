import { and, type Column, eq, type SQL } from "drizzle-orm";

/**
 * Tenant-scoped filter helper. Every org-owned query must go through this
 * so a missing WHERE cannot silently become a cross-tenant read.
 */
export function forOrg<T extends { orgId: Column } | { organizationId: Column }>(
  table: T,
  orgId: string,
): SQL {
  if ("orgId" in table) {
    return eq(table.orgId, orgId);
  }
  return eq(table.organizationId, orgId);
}

export function andForOrg<T extends { orgId: Column } | { organizationId: Column }>(
  table: T,
  orgId: string,
  ...conditions: Array<SQL | undefined>
): SQL {
  const combined = and(forOrg(table, orgId), ...conditions);
  if (!combined) {
    throw new Error("andForOrg requires at least one condition");
  }
  return combined;
}

export type OrgScope = {
  orgId: string;
};

export function assertOrgScope(scope: OrgScope | null | undefined): asserts scope is OrgScope {
  if (!scope?.orgId) {
    throw new Error("Missing org scope");
  }
}
