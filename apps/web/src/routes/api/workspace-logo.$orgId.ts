import { organizationLogo, withOrgRls } from "@gitzmo/db";
import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "#/lib/auth.server";
import { getDb } from "#/lib/db.server";

export const Route = createFileRoute("/api/workspace-logo/$orgId")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        if (!isAuthConfigured()) {
          return new Response("Auth is not configured", { status: 503 });
        }
        const headers = request.headers;
        const session = await getAuth().api.getSession({ headers });
        if (!session) {
          return new Response("Unauthorized", { status: 401 });
        }

        const orgId = params.orgId;
        if (!orgId) {
          return new Response("Not found", { status: 404 });
        }

        const db = getDb();
        const rows = await withOrgRls(db, orgId, async (tx) =>
          tx
            .select({
              contentType: organizationLogo.contentType,
              dataBase64: organizationLogo.dataBase64,
              updatedAt: organizationLogo.updatedAt,
            })
            .from(organizationLogo)
            .where(eq(organizationLogo.organizationId, orgId))
            .limit(1),
        );
        const row = rows[0];
        if (!row) {
          return new Response("Not found", { status: 404 });
        }

        // Confirm the caller belongs to this workspace.
        await getAuth().api.setActiveOrganization({
          headers,
          body: { organizationId: orgId },
        });
        const org = await getAuth().api.getFullOrganization({ headers });
        if (!org || org.id !== orgId) {
          return new Response("Forbidden", { status: 403 });
        }

        const bytes = Buffer.from(row.dataBase64, "base64");
        return new Response(bytes, {
          status: 200,
          headers: {
            "Content-Type": row.contentType,
            "Cache-Control": "private, max-age=3600",
            "Content-Length": String(bytes.byteLength),
          },
        });
      },
    },
  },
});
