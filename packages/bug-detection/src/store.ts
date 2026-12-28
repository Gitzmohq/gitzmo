import { createId } from "@gitzmo/core";
import { type Database, forOrg, withOrgRls } from "@gitzmo/db";
import { bugDetection } from "@gitzmo/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import type { BugStatus } from "./constants";
import type { BugExportItem, BugsJson, ReportBugInput } from "./schema";
import { slugifyBugTitle, uniqueSlug } from "./slug";

export type BugDetectionRow = typeof bugDetection.$inferSelect;

export type ListBugsFilter = {
  orgId: string;
  repoId?: string;
  language?: string;
  severity?: string;
  category?: string;
  status?: string;
  verifier?: string;
  limit?: number;
};

function toExportItem(row: BugDetectionRow): BugExportItem {
  return {
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    category: row.category,
    language: row.language,
    severity: row.severity,
    confidence: row.confidence,
    file: row.filePath,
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

export async function listBugDetections(
  db: Database,
  filter: ListBugsFilter,
): Promise<BugDetectionRow[]> {
  return withOrgRls(db, filter.orgId, async (tx) => {
    const conditions = [forOrg(bugDetection, filter.orgId)];
    if (filter.repoId) conditions.push(eq(bugDetection.repoId, filter.repoId));
    if (filter.language) conditions.push(eq(bugDetection.language, filter.language));
    if (filter.severity) conditions.push(eq(bugDetection.severity, filter.severity));
    if (filter.category) conditions.push(eq(bugDetection.category, filter.category));
    if (filter.status) conditions.push(eq(bugDetection.status, filter.status));
    if (filter.verifier) conditions.push(eq(bugDetection.verifier, filter.verifier));

    return tx
      .select()
      .from(bugDetection)
      .where(and(...conditions))
      .orderBy(desc(bugDetection.createdAt))
      .limit(filter.limit ?? 200);
  });
}

export async function getBugDetection(
  db: Database,
  options: { orgId: string; id?: string; slug?: string; repoId?: string },
): Promise<BugDetectionRow | null> {
  return withOrgRls(db, options.orgId, async (tx) => {
    const conditions = [forOrg(bugDetection, options.orgId)];
    if (options.id) conditions.push(eq(bugDetection.id, options.id));
    if (options.slug) conditions.push(eq(bugDetection.slug, options.slug));
    if (options.repoId) conditions.push(eq(bugDetection.repoId, options.repoId));

    const rows = await tx
      .select()
      .from(bugDetection)
      .where(and(...conditions))
      .limit(1);
    return rows[0] ?? null;
  });
}

export async function insertBugFinding(
  db: Database,
  options: {
    orgId: string;
    repoId: string;
    finding: ReportBugInput;
  },
): Promise<BugDetectionRow> {
  return withOrgRls(db, options.orgId, async (tx) => {
    const existing = await tx
      .select({ slug: bugDetection.slug })
      .from(bugDetection)
      .where(and(forOrg(bugDetection, options.orgId), eq(bugDetection.repoId, options.repoId)));
    const slugSet = new Set(existing.map((row) => row.slug));
    const slug = uniqueSlug(
      options.finding.slug ?? slugifyBugTitle(options.finding.title),
      slugSet,
    );
    const now = new Date();
    const status = options.finding.status ?? "open";
    const resolvedStatuses = new Set(["fixed", "false_positive", "withdrawn"]);

    const row = {
      id: createId("bug"),
      orgId: options.orgId,
      repoId: options.repoId,
      pullRequestId: options.finding.pullRequestId ?? null,
      commitSha: options.finding.commitSha ?? null,
      branch: options.finding.branch ?? null,
      slug,
      title: options.finding.title,
      summary: options.finding.summary,
      category: options.finding.category,
      language: options.finding.language,
      severity: options.finding.severity,
      confidence: options.finding.confidence,
      filePath: options.finding.filePath,
      startLine: options.finding.startLine,
      endLine: options.finding.endLine,
      ruleSource: options.finding.ruleSource,
      triggerTrace: options.finding.triggerTrace,
      reproduction: options.finding.reproduction,
      suggestedPatch: options.finding.suggestedPatch ?? null,
      status,
      verifier: options.finding.verifier ?? "gitzmo-graph-ai",
      createdAt: now,
      updatedAt: now,
      resolvedAt: resolvedStatuses.has(status) ? now : null,
    };

    await tx.insert(bugDetection).values(row);
    return row;
  });
}

export async function updateBugStatus(
  db: Database,
  options: { orgId: string; id: string; status: BugStatus },
): Promise<BugDetectionRow | null> {
  return withOrgRls(db, options.orgId, async (tx) => {
    const now = new Date();
    const resolvedStatuses = new Set(["fixed", "false_positive", "withdrawn"]);
    await tx
      .update(bugDetection)
      .set({
        status: options.status,
        updatedAt: now,
        resolvedAt: resolvedStatuses.has(options.status) ? now : null,
      })
      .where(and(forOrg(bugDetection, options.orgId), eq(bugDetection.id, options.id)));

    const rows = await tx
      .select()
      .from(bugDetection)
      .where(and(forOrg(bugDetection, options.orgId), eq(bugDetection.id, options.id)))
      .limit(1);
    return rows[0] ?? null;
  });
}

export async function exportBugsJson(
  db: Database,
  options: {
    orgId: string;
    repoId?: string;
    repoFullName?: string;
    status?: string;
  },
): Promise<BugsJson> {
  const rows = await listBugDetections(db, {
    orgId: options.orgId,
    repoId: options.repoId,
    status: options.status,
    limit: 5_000,
  });

  return {
    version: 1,
    orgId: options.orgId,
    repoId: options.repoId,
    repoFullName: options.repoFullName,
    generatedAt: new Date().toISOString(),
    bugs: rows.map(toExportItem),
  };
}

export type BugStats = {
  openCritical: number;
  openHigh: number;
  confirmed: number;
  fixed: number;
  falsePositive: number;
  withdrawn: number;
  open: number;
  total: number;
  falsePositiveRate: number;
  byLanguage: Record<string, number>;
  byVerifier: Record<string, number>;
  bySeverity: Record<string, number>;
  byCategory: Record<string, number>;
};

export function computeBugStats(rows: BugDetectionRow[]): BugStats {
  const stats: BugStats = {
    openCritical: 0,
    openHigh: 0,
    confirmed: 0,
    fixed: 0,
    falsePositive: 0,
    withdrawn: 0,
    open: 0,
    total: rows.length,
    falsePositiveRate: 0,
    byLanguage: {},
    byVerifier: {},
    bySeverity: {},
    byCategory: {},
  };

  for (const row of rows) {
    stats.byLanguage[row.language] = (stats.byLanguage[row.language] ?? 0) + 1;
    stats.byVerifier[row.verifier] = (stats.byVerifier[row.verifier] ?? 0) + 1;
    stats.bySeverity[row.severity] = (stats.bySeverity[row.severity] ?? 0) + 1;
    stats.byCategory[row.category] = (stats.byCategory[row.category] ?? 0) + 1;

    if (row.status === "open") {
      stats.open += 1;
      if (row.severity === "critical") stats.openCritical += 1;
      if (row.severity === "high") stats.openHigh += 1;
    } else if (row.status === "confirmed") {
      stats.confirmed += 1;
    } else if (row.status === "fixed") {
      stats.fixed += 1;
    } else if (row.status === "false_positive") {
      stats.falsePositive += 1;
    } else if (row.status === "withdrawn") {
      stats.withdrawn += 1;
    }
  }

  const decided = stats.fixed + stats.falsePositive + stats.confirmed + stats.withdrawn;
  stats.falsePositiveRate =
    decided > 0 ? Math.round((stats.falsePositive / decided) * 1000) / 10 : 0;

  return stats;
}

/** Used by jobs to insert many accepted findings in one RLS transaction. */
export async function insertAcceptedFindings(
  db: Database,
  options: {
    orgId: string;
    repoId: string;
    pullRequestId?: string | null;
    commitSha?: string | null;
    branch?: string | null;
    findings: Array<ReportBugInput>;
  },
): Promise<BugDetectionRow[]> {
  if (options.findings.length === 0) return [];

  return withOrgRls(db, options.orgId, async (tx) => {
    const existing = await tx
      .select({ slug: bugDetection.slug })
      .from(bugDetection)
      .where(and(forOrg(bugDetection, options.orgId), eq(bugDetection.repoId, options.repoId)));
    const slugSet = new Set(existing.map((row) => row.slug));
    const now = new Date();
    const rows: BugDetectionRow[] = [];

    for (const finding of options.findings) {
      const slug = uniqueSlug(finding.slug ?? slugifyBugTitle(finding.title), slugSet);
      const row: BugDetectionRow = {
        id: createId("bug"),
        orgId: options.orgId,
        repoId: options.repoId,
        pullRequestId: finding.pullRequestId ?? options.pullRequestId ?? null,
        commitSha: finding.commitSha ?? options.commitSha ?? null,
        branch: finding.branch ?? options.branch ?? null,
        slug,
        title: finding.title,
        summary: finding.summary,
        category: finding.category,
        language: finding.language,
        severity: finding.severity,
        confidence: finding.confidence,
        filePath: finding.filePath,
        startLine: finding.startLine,
        endLine: finding.endLine,
        ruleSource: finding.ruleSource,
        triggerTrace: finding.triggerTrace,
        reproduction: finding.reproduction,
        suggestedPatch: finding.suggestedPatch ?? null,
        status: finding.status ?? "open",
        verifier: finding.verifier ?? "gitzmo-graph-ai",
        createdAt: now,
        updatedAt: now,
        resolvedAt: null,
      };
      rows.push(row);
    }

    if (rows.length > 0) {
      await tx.insert(bugDetection).values(rows);
    }
    return rows;
  });
}

export async function countOpenCriticalHigh(
  db: Database,
  options: { orgId: string; repoId?: string },
): Promise<number> {
  return withOrgRls(db, options.orgId, async (tx) => {
    const conditions = [
      forOrg(bugDetection, options.orgId),
      eq(bugDetection.status, "open"),
      sql`${bugDetection.severity} in ('critical', 'high')`,
    ];
    if (options.repoId) conditions.push(eq(bugDetection.repoId, options.repoId));

    const rows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(bugDetection)
      .where(and(...conditions));
    return Number(rows[0]?.count ?? 0);
  });
}
