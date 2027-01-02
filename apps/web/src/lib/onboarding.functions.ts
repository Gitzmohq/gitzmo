import { resolveIsInstanceAdmin } from "@gitzmo/auth";
import {
  invitation as invitationTable,
  organization as organizationTable,
} from "@gitzmo/db/schema";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

export type PendingInvitationSummary = {
  id: string;
  organizationName: string | null;
  organizationSlug: string | null;
  role: string | null;
  expiresAt: string | null;
};

function selfHostRestrictsOrgCreation(): boolean {
  const value = String(process.env.GITZMO_SELF_HOST || "")
    .trim()
    .toLowerCase();
  return value === "1" || value === "true";
}

/**
 * Onboarding context: whether the signed-in user may create an org, plus pending invites.
 */
export const getOnboardingContext = createServerFn({ method: "GET" }).handler(async () => {
  if (!isAuthConfigured()) {
    return {
      canCreateOrganization: false,
      selfHost: false,
      invitations: [] as PendingInvitationSummary[],
    };
  }

  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) {
    return {
      canCreateOrganization: false,
      selfHost: false,
      invitations: [] as PendingInvitationSummary[],
    };
  }

  const selfHost = selfHostRestrictsOrgCreation();
  let invitations: PendingInvitationSummary[] = [];

  try {
    const db = getDb();
    const email = String(session.user.email || "")
      .trim()
      .toLowerCase();
    const rows = await db
      .select({
        id: invitationTable.id,
        role: invitationTable.role,
        expiresAt: invitationTable.expiresAt,
        organizationName: organizationTable.name,
        organizationSlug: organizationTable.slug,
      })
      .from(invitationTable)
      .innerJoin(organizationTable, eq(organizationTable.id, invitationTable.organizationId))
      .where(
        and(
          sql`lower(${invitationTable.email}) = ${email}`,
          eq(invitationTable.status, "pending"),
          gt(invitationTable.expiresAt, new Date()),
        ),
      );
    invitations = rows.map((row) => ({
      id: row.id,
      organizationName: row.organizationName,
      organizationSlug: row.organizationSlug,
      role: row.role,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    }));
  } catch {
    invitations = [];
  }

  let canCreateOrganization = !selfHost;
  if (selfHost) {
    canCreateOrganization = resolveIsInstanceAdmin({
      email: session.user.email,
      isInstanceAdmin: (session.user as { isInstanceAdmin?: boolean | null }).isInstanceAdmin,
    });
  }

  return { canCreateOrganization, selfHost, invitations };
});
