import { canViewRepos, principalFromMembership, requireOrgPermission } from "@gitzmo/auth";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { codeExplanation, codeSnapshot, repo } from "@gitzmo/db/schema";
import { type ExplainScopeType, readExplainDailyTokenLimit } from "@gitzmo/explain";
import { enqueueJobDeduped } from "@gitzmo/jobs";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { hasExplain } from "#/generated/features";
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

function requireExplainEnabled() {
  if (!hasExplain) throw new Error("Explain feature is disabled");
}

function startOfUtcDay(date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export type ExplanationView = {
  id: string;
  scopeType: string;
  scopePath: string;
  status: string;
  summary: string | null;
  details: {
    purpose?: string;
    responsibilities?: string[];
    dataFlow?: string;
    entryPoints?: string[];
    caveats?: string[];
  } | null;
  mermaidDiagram: string | null;
  modelId: string;
  promptVersion: string;
  inputTokens: number | null;
  outputTokens: number | null;
  error: string | null;
  updatedAt: string;
};

function toExplanationView(row: typeof codeExplanation.$inferSelect): ExplanationView {
  const details =
    row.detailsJson && typeof row.detailsJson === "object" && !Array.isArray(row.detailsJson)
      ? (row.detailsJson as ExplanationView["details"])
      : null;
  return {
    id: row.id,
    scopeType: row.scopeType,
    scopePath: row.scopePath,
    status: row.status,
    summary: row.summary,
    details,
    mermaidDiagram: row.mermaidDiagram,
    modelId: row.modelId,
    promptVersion: row.promptVersion,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    error: row.error,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const getCachedExplanation = createServerFn({ method: "GET" })
  .validator(
    (input: { orgId: string; repoId: string; scopeType: ExplainScopeType; scopePath?: string }) =>
      input,
  )
  .handler(async ({ data }) => {
    requireExplainEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: "check",
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "repo", action: "view" },
      data.orgId,
    );

    const scopePath = data.scopePath ?? "";
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const rows = await tx
        .select()
        .from(codeExplanation)
        .where(
          and(
            forOrg(codeExplanation, data.orgId),
            eq(codeExplanation.repoId, data.repoId),
            eq(codeExplanation.scopeType, data.scopeType),
            eq(codeExplanation.scopePath, scopePath),
          ),
        )
        .orderBy(desc(codeExplanation.updatedAt))
        .limit(1);
      return {
        explanation: rows[0] ? toExplanationView(rows[0]) : null,
      };
    });
  });

export const getExplainTokenUsage = createServerFn({ method: "GET" })
  .validator((input: { orgId: string }) => input)
  .handler(async ({ data }) => {
    requireExplainEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");

    const db = getDb();
    const since = startOfUtcDay();
    const limit = readExplainDailyTokenLimit();
    return withOrgRls(db, data.orgId, async (tx) => {
      const rows = await tx
        .select({
          input: sql<number>`coalesce(sum(${codeExplanation.inputTokens}), 0)`,
          output: sql<number>`coalesce(sum(${codeExplanation.outputTokens}), 0)`,
        })
        .from(codeExplanation)
        .where(and(forOrg(codeExplanation, data.orgId), gte(codeExplanation.createdAt, since)));
      const used = Number(rows[0]?.input ?? 0) + Number(rows[0]?.output ?? 0);
      return { used, limit, remaining: Math.max(0, limit - used) };
    });
  });

export const requestExplanation = createServerFn({ method: "POST" })
  .validator(
    (input: {
      orgId: string;
      repoId: string;
      scopeType: ExplainScopeType;
      scopePath?: string;
      force?: boolean;
    }) => input,
  )
  .handler(async ({ data }) => {
    requireExplainEnabled();
    const { membership } = await requireSessionMembership(data.orgId);
    if (!canViewRepos(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: "check",
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "repo", action: "view" },
      data.orgId,
    );

    const scopePath = data.scopePath ?? "";
    const db = getDb();
    return withOrgRls(db, data.orgId, async (tx) => {
      const repos = await tx
        .select()
        .from(repo)
        .where(and(forOrg(repo, data.orgId), eq(repo.id, data.repoId)))
        .limit(1);
      if (!repos[0]) throw new Error("Repository not found");

      const snapshots = await tx
        .select()
        .from(codeSnapshot)
        .where(
          and(
            forOrg(codeSnapshot, data.orgId),
            eq(codeSnapshot.repoId, data.repoId),
            inArray(codeSnapshot.status, ["ready", "partial"]),
          ),
        )
        .orderBy(desc(codeSnapshot.indexedAt))
        .limit(24);
      const ready = snapshots.find((row) => row.status === "ready");
      const snapshot = ready ?? snapshots.find((row) => row.status === "partial") ?? null;
      if (!snapshot) {
        throw new Error("Index this repository before generating explanations.");
      }

      const jobKey = `${data.repoId}:${data.scopeType}:${scopePath}:${data.force ? "force" : "cache"}`;
      await enqueueJobDeduped(tx, {
        orgId: data.orgId,
        name: "code.explain",
        payload: {
          orgId: data.orgId,
          repoId: data.repoId,
          snapshotId: snapshot.id,
          scopeType: data.scopeType,
          scopePath,
          force: Boolean(data.force),
          jobKey,
        },
        dedupeField: "jobKey",
      });

      return { status: "pending" as const, jobKey };
    });
  });
