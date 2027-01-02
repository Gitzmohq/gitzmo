import { canUpdateOrganization } from "@gitzmo/auth";
import { organization, organizationLogo, withOrgRls } from "@gitzmo/db";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";
import { validateWorkspaceLogoUpload, workspaceLogoPublicPath } from "./workspace-logo";

async function requireEditableOrganization(orgId: string) {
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
  if (!membership || !canUpdateOrganization(membership.role)) {
    throw new Error("Forbidden");
  }
  return { session, org, membership, headers };
}

export const saveWorkspaceLogo = createServerFn({ method: "POST" })
  .validator(
    (input: { orgId: string; contentType: string; dataBase64: string; byteSize: number }) => input,
  )
  .handler(async ({ data }) => {
    await requireEditableOrganization(data.orgId);
    const validation = validateWorkspaceLogoUpload({
      contentType: data.contentType,
      byteLength: data.byteSize,
    });
    if (!validation.ok) {
      return { ok: false as const, message: validation.message, logoUrl: null as string | null };
    }
    if (!data.dataBase64 || data.dataBase64.length < 8) {
      return { ok: false as const, message: "Logo file is empty.", logoUrl: null };
    }

    const db = getDb();
    const updatedAt = new Date();
    await withOrgRls(db, data.orgId, async (tx) => {
      await tx
        .insert(organizationLogo)
        .values({
          organizationId: data.orgId,
          contentType: validation.contentType,
          dataBase64: data.dataBase64,
          byteSize: data.byteSize,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: organizationLogo.organizationId,
          set: {
            contentType: validation.contentType,
            dataBase64: data.dataBase64,
            byteSize: data.byteSize,
            updatedAt,
          },
        });
    });

    const logoUrl = workspaceLogoPublicPath(data.orgId, updatedAt.getTime());
    await db.update(organization).set({ logo: logoUrl }).where(eq(organization.id, data.orgId));

    return { ok: true as const, message: "Logo saved.", logoUrl };
  });

export const removeWorkspaceLogo = createServerFn({ method: "POST" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    await requireEditableOrganization(data.orgId);
    const db = getDb();
    await withOrgRls(db, data.orgId, async (tx) => {
      await tx.delete(organizationLogo).where(eq(organizationLogo.organizationId, data.orgId));
    });
    await db.update(organization).set({ logo: null }).where(eq(organization.id, data.orgId));
    return { ok: true as const, message: "Logo removed.", logoUrl: null as string | null };
  });
