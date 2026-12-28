import { canViewRepos, principalFromMembership, requireOrgPermission } from "@gitzmo/auth";
import {
  type BugStatus,
  computeBugStats,
  exportBugsJson,
  getBugDetection,
  listBugDetections,
  updateBugStatus,
} from "@gitzmo/bug-detection";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { repo } from "@gitzmo/db/schema";
import { enqueueJobDeduped } from "@gitzmo/jobs";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, eq } from "drizzle-orm";
import { hasBugDetection } from "#/generated/features";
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

function requireBugDetectionEnabled() {
  if (!hasBugDetection) throw new Error("Bug detection feature is disabled");
}

function assertRepoView(orgId: string, role: string) {
  if (!canViewRepos(role)) throw new Error("Forbidden");
  requireOrgPermission(
    principalFromMembership({
      userId: "check",
      orgId,
      role,
    }),
    { resource: "repo", action: "view" },
    orgId,
  );
}

export type BugView = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  language: string;
  severity: string;
  confidence: number;
  filePath: string;
  startLine: number;
  endLine: number;
  ruleSource: string;
  triggerTrace: string;
  reproduction: string;
  suggestedPatch: string | null;
  status: string;
  verifier: string;
  commitSha: string | null;
  branch: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

function toBugView(row: Awaited<ReturnType<typeof listBugDetections>>[number]): BugView {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    category: row.category,
    language: row.language,
    severity: row.severity,
    confidence: row.confidence,
    filePath: row.filePath,
    startLine: row.startLine,
    endLine: row.endLine,
    ruleSource: row.ruleSource,
    triggerTrace: row.triggerTrace,
    reproduction: row.reproduction,
    suggestedPatch: row.suggestedPatch,
    status: row.status,
    verifier: row.verifier,
    commitSha: row.commitSha,
    branch: row.branch,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
  };
}

export const getRepoBugsDashboard = createServerFn({ method: "GET" })
  .validator(
    (input: {
      orgId: string;
      repoId: string;
      language?: string;
      severity?: string;
      category?: string;
      status?: string;
      verifier?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    requireBugDetectionEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    assertRepoView(data.orgId, membership.role);

    const db = getDb();
    const [allRows, filteredRows, repos] = await Promise.all([
      listBugDetections(db, { orgId: data.orgId, repoId: data.repoId, limit: 5_000 }),
      listBugDetections(db, {
        orgId: data.orgId,
        repoId: data.repoId,
        language: data.language,
        severity: data.severity,
        category: data.category,
        status: data.status,
        verifier: data.verifier,
        limit: 500,
      }),
      withOrgRls(db, data.orgId, async (tx) =>
        tx
          .select({ fullName: repo.fullName, lastBugScanAt: repo.lastBugScanAt })
          .from(repo)
          .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
          .limit(1),
      ),
    ]);

    return {
      repoFullName: repos[0]?.fullName ?? null,
      lastScanAt: repos[0]?.lastBugScanAt?.toISOString() ?? null,
      stats: computeBugStats(allRows),
      bugs: filteredRows.map(toBugView),
    };
  });

export const getBugDetail = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string; idOrSlug: string }) => input)
  .handler(async ({ data }) => {
    requireBugDetectionEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    assertRepoView(data.orgId, membership.role);

    const db = getDb();
    const byId = await getBugDetection(db, {
      orgId: data.orgId,
      repoId: data.repoId,
      id: data.idOrSlug,
    });
    if (byId) return { bug: toBugView(byId) };
    const bySlug = await getBugDetection(db, {
      orgId: data.orgId,
      repoId: data.repoId,
      slug: data.idOrSlug,
    });
    if (!bySlug) throw new Error("Bug not found");
    return { bug: toBugView(bySlug) };
  });

export const triggerBugScan = createServerFn({ method: "POST" })
  .validator(
    (input: {
      orgId: string;
      repoId: string;
      scope?: "pr" | "paths" | "snapshot";
      pullNumber?: number;
      paths?: string[];
      commitSha?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    requireBugDetectionEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    assertRepoView(data.orgId, membership.role);

    const db = getDb();
    await enqueueJobDeduped(db, {
      orgId: data.orgId,
      name: "code.bugscan",
      payload: {
        orgId: data.orgId,
        repoId: data.repoId,
        scope: data.scope ?? "snapshot",
        pullNumber: data.pullNumber,
        paths: data.paths,
        commitSha: data.commitSha,
        force: false,
      },
      dedupeField: "repoId",
    });
    return { status: "queued" as const };
  });

export const setBugStatus = createServerFn({ method: "POST" })
  .validator((input: { orgId: string; id: string; status: BugStatus }) => input)
  .handler(async ({ data }) => {
    requireBugDetectionEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    assertRepoView(data.orgId, membership.role);

    const db = getDb();
    const bug = await updateBugStatus(db, {
      orgId: data.orgId,
      id: data.id,
      status: data.status,
    });
    if (!bug) throw new Error("Bug not found");
    return { bug: toBugView(bug) };
  });

export const exportRepoBugsJson = createServerFn({ method: "GET" })
  .validator((input: { orgId: string; repoId: string }) => input)
  .handler(async ({ data }) => {
    requireBugDetectionEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    assertRepoView(data.orgId, membership.role);

    const db = getDb();
    const repos = await withOrgRls(db, data.orgId, async (tx) =>
      tx
        .select({ fullName: repo.fullName })
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1),
    );
    return exportBugsJson(db, {
      orgId: data.orgId,
      repoId: data.repoId,
      repoFullName: repos[0]?.fullName,
    });
  });
