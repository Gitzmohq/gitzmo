import {
  exportBugsJson,
  gateBugFindings,
  getBugDetection,
  insertBugFinding,
  listBugDetections,
  reportBugInputSchema,
  updateBugStatus,
} from "@gitzmo/bug-detection";
import type { Database } from "@gitzmo/db";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { repo } from "@gitzmo/db/schema";
import { enqueueJobDeduped } from "@gitzmo/jobs";
import { authenticateApiKey, extractBearerOrApiKey } from "@gitzmo/mcp";
import { and, eq } from "drizzle-orm";
import type { Hono } from "hono";

async function requireApiOrg(db: Database, request: Request) {
  const rawKey = extractBearerOrApiKey(request.headers);
  if (!rawKey) {
    return {
      error: Response.json({ error: "Missing Authorization Bearer or x-api-key" }, { status: 401 }),
    };
  }
  const auth = await authenticateApiKey({ db, rawKey });
  if (!auth.ok) {
    return { error: Response.json({ error: auth.error }, { status: auth.status }) };
  }
  return { orgId: auth.auth.orgId };
}

export function mountBugRoutes(app: Hono, db: Database) {
  app.get("/v1/bugs.json", async (c) => {
    const auth = await requireApiOrg(db, c.req.raw);
    if ("error" in auth) return auth.error;

    const repoId = c.req.query("repoId") || undefined;
    const status = c.req.query("status") || undefined;
    let repoFullName: string | undefined;
    if (repoId) {
      const rows = await withOrgRls(db, auth.orgId, async (tx) =>
        tx
          .select({ fullName: repo.fullName })
          .from(repo)
          .where(and(forOrg(repo, auth.orgId), eq(repo.id, repoId)))
          .limit(1),
      );
      repoFullName = rows[0]?.fullName;
    }

    const payload = await exportBugsJson(db, {
      orgId: auth.orgId,
      repoId,
      repoFullName,
      status,
    });
    return c.json(payload);
  });

  app.get("/v1/bugs", async (c) => {
    const auth = await requireApiOrg(db, c.req.raw);
    if ("error" in auth) return auth.error;

    const rows = await listBugDetections(db, {
      orgId: auth.orgId,
      repoId: c.req.query("repoId") || undefined,
      language: c.req.query("language") || undefined,
      severity: c.req.query("severity") || undefined,
      category: c.req.query("category") || undefined,
      status: c.req.query("status") || undefined,
      verifier: c.req.query("verifier") || undefined,
      limit: c.req.query("limit") ? Number(c.req.query("limit")) : undefined,
    });
    return c.json({ bugs: rows });
  });

  app.get("/v1/bugs/:idOrSlug", async (c) => {
    const auth = await requireApiOrg(db, c.req.raw);
    if ("error" in auth) return auth.error;
    const idOrSlug = c.req.param("idOrSlug");
    const repoId = c.req.query("repoId") || undefined;
    const byId = await getBugDetection(db, {
      orgId: auth.orgId,
      id: idOrSlug,
      repoId,
    });
    if (byId) return c.json({ bug: byId });
    const bySlug = await getBugDetection(db, {
      orgId: auth.orgId,
      slug: idOrSlug,
      repoId,
    });
    if (!bySlug) return c.json({ error: "Bug not found" }, 404);
    return c.json({ bug: bySlug });
  });

  app.post("/v1/bugs/scan", async (c) => {
    const auth = await requireApiOrg(db, c.req.raw);
    if ("error" in auth) return auth.error;
    const body = (await c.req.json()) as {
      repoId?: string;
      scope?: "pr" | "paths" | "snapshot";
      pullNumber?: number;
      paths?: string[];
      commitSha?: string;
    };
    if (!body.repoId) return c.json({ error: "repoId is required" }, 400);

    await enqueueJobDeduped(db, {
      orgId: auth.orgId,
      name: "code.bugscan",
      payload: {
        orgId: auth.orgId,
        repoId: body.repoId,
        scope: body.scope ?? "snapshot",
        pullNumber: body.pullNumber,
        paths: body.paths,
        commitSha: body.commitSha,
        force: false,
      },
      dedupeField: "repoId",
    });
    return c.json({ status: "queued", job: "code.bugscan" }, 202);
  });

  app.post("/v1/bugs", async (c) => {
    const auth = await requireApiOrg(db, c.req.raw);
    if ("error" in auth) return auth.error;
    const body = (await c.req.json()) as { repoId?: string; finding?: unknown };
    if (!body.repoId) return c.json({ error: "repoId is required" }, 400);
    const parsed = reportBugInputSchema.safeParse(body.finding);
    if (!parsed.success) {
      return c.json({ error: "Invalid finding", issues: parsed.error.issues }, 400);
    }
    const gated = gateBugFindings([parsed.data]);
    if (gated.accepted.length === 0) {
      return c.json(
        { error: "Finding failed evidence gate", reasons: gated.rejected[0]?.reasons ?? [] },
        400,
      );
    }
    const accepted = gated.accepted[0];
    if (!accepted) {
      return c.json({ error: "Finding failed evidence gate" }, 400);
    }
    const bug = await insertBugFinding(db, {
      orgId: auth.orgId,
      repoId: body.repoId,
      finding: { ...accepted, status: parsed.data.status ?? "open" },
    });
    return c.json({ bug }, 201);
  });

  app.patch("/v1/bugs/:id/status", async (c) => {
    const auth = await requireApiOrg(db, c.req.raw);
    if ("error" in auth) return auth.error;
    const body = (await c.req.json()) as {
      status?: "open" | "confirmed" | "fixed" | "false_positive" | "withdrawn";
    };
    if (!body.status) return c.json({ error: "status is required" }, 400);
    const bug = await updateBugStatus(db, {
      orgId: auth.orgId,
      id: c.req.param("id"),
      status: body.status,
    });
    if (!bug) return c.json({ error: "Bug not found" }, 404);
    return c.json({ bug });
  });
}
