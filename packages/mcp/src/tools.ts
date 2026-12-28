import { summarizeLatency } from "@gitzmo/analytics";
import {
  exportBugsJson,
  gateBugFindings,
  getBugDetection,
  insertBugFinding,
  listBugDetections,
  reportBugInputSchema,
  updateBugStatus,
} from "@gitzmo/bug-detection";
import { type Database, forOrg, withOrgRls } from "@gitzmo/db";
import {
  analyticsDaily,
  codeCoupling,
  codeDependency,
  codeExplanation,
  codeFileMetric,
  codeSnapshot,
  pullRequest,
  pullRequestFile,
  pullRequestImpact,
  pullRequestMetric,
  repo,
} from "@gitzmo/db/schema";
import { computeBlastRadius } from "@gitzmo/impact";
import { enqueueJobDeduped } from "@gitzmo/jobs";
import { buildArchitectureMermaid } from "@gitzmo/map";
import { and, desc, eq, sql } from "drizzle-orm";

export const readTools = [
  "list_repos",
  "get_repo_architecture",
  "get_file_dependencies",
  "get_blast_radius",
  "get_code_hotspots",
  "get_review_analytics",
  "detect_bugs",
  "list_bugs",
  "get_bug",
  "report_bug",
  "update_bug_status",
] as const;

export type ReadToolName = (typeof readTools)[number];

export type McpToolContext = {
  db: Database;
  orgId: string;
};

function jsonResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export async function listRepos(ctx: McpToolContext) {
  return withOrgRls(ctx.db, ctx.orgId, async (tx) => {
    const repos = await tx
      .select({
        id: repo.id,
        fullName: repo.fullName,
        defaultBranch: repo.defaultBranch,
        enabled: repo.enabled,
        private: repo.private,
      })
      .from(repo)
      .where(forOrg(repo, ctx.orgId))
      .orderBy(repo.fullName);

    const snapshots = await tx
      .select({
        repoId: codeSnapshot.repoId,
        status: codeSnapshot.status,
        commitSha: codeSnapshot.commitSha,
        indexedAt: codeSnapshot.indexedAt,
        healthGrade: codeSnapshot.healthGrade,
      })
      .from(codeSnapshot)
      .where(and(forOrg(codeSnapshot, ctx.orgId), eq(codeSnapshot.status, "ready")))
      .orderBy(desc(codeSnapshot.indexedAt));

    const latestByRepo = new Map<string, (typeof snapshots)[number]>();
    for (const snapshot of snapshots) {
      if (!latestByRepo.has(snapshot.repoId)) {
        latestByRepo.set(snapshot.repoId, snapshot);
      }
    }

    return jsonResult({
      repos: repos.map((item) => ({
        ...item,
        latestSnapshot: latestByRepo.get(item.id) ?? null,
      })),
    });
  });
}

export async function getRepoArchitecture(ctx: McpToolContext, input: { repoId: string }) {
  return withOrgRls(ctx.db, ctx.orgId, async (tx) => {
    const snapshots = await tx
      .select()
      .from(codeSnapshot)
      .where(
        and(
          forOrg(codeSnapshot, ctx.orgId),
          eq(codeSnapshot.repoId, input.repoId),
          eq(codeSnapshot.status, "ready"),
        ),
      )
      .orderBy(desc(codeSnapshot.indexedAt))
      .limit(1);
    const snapshot = snapshots[0];
    if (!snapshot) {
      return jsonResult({ error: "No ready code index snapshot for this repository." });
    }

    const [files, edges, explanation] = await Promise.all([
      tx
        .select({
          path: codeFileMetric.path,
          directory: codeFileMetric.directory,
          language: codeFileMetric.language,
          loc: codeFileMetric.loc,
          fanIn: codeFileMetric.fanIn,
          fanOut: codeFileMetric.fanOut,
          cyclomaticComplexity: codeFileMetric.cyclomaticComplexity,
        })
        .from(codeFileMetric)
        .where(and(forOrg(codeFileMetric, ctx.orgId), eq(codeFileMetric.snapshotId, snapshot.id))),
      tx
        .select({
          sourcePath: codeDependency.sourcePath,
          targetPath: codeDependency.targetPath,
        })
        .from(codeDependency)
        .where(and(forOrg(codeDependency, ctx.orgId), eq(codeDependency.snapshotId, snapshot.id))),
      tx
        .select()
        .from(codeExplanation)
        .where(
          and(
            forOrg(codeExplanation, ctx.orgId),
            eq(codeExplanation.repoId, input.repoId),
            eq(codeExplanation.scopeType, "architecture"),
            eq(codeExplanation.status, "ready"),
          ),
        )
        .orderBy(desc(codeExplanation.updatedAt))
        .limit(1),
    ]);

    const resolvedEdges = edges
      .filter((edge) => edge.targetPath)
      .map((edge) => ({
        sourcePath: edge.sourcePath,
        targetPath: edge.targetPath as string,
      }));

    const folderCounts = new Map<string, number>();
    for (const file of files) {
      const folder = file.directory || "(root)";
      folderCounts.set(folder, (folderCounts.get(folder) ?? 0) + 1);
    }

    const topFiles = [...files]
      .sort((a, b) => (b.fanIn ?? 0) + (b.fanOut ?? 0) - ((a.fanIn ?? 0) + (a.fanOut ?? 0)))
      .slice(0, 20);

    return jsonResult({
      snapshot: {
        id: snapshot.id,
        commitSha: snapshot.commitSha,
        healthGrade: snapshot.healthGrade,
        fileCount: snapshot.fileCount,
        cycleCount: snapshot.cycleCount,
      },
      folders: [...folderCounts.entries()]
        .map(([path, fileCount]) => ({ path, fileCount }))
        .sort((a, b) => b.fileCount - a.fileCount)
        .slice(0, 40),
      topFiles,
      mermaid: buildArchitectureMermaid({ edges: resolvedEdges }),
      explanation: explanation[0]
        ? {
            summary: explanation[0].summary,
            details: explanation[0].detailsJson,
            modelId: explanation[0].modelId,
            updatedAt: explanation[0].updatedAt,
          }
        : null,
    });
  });
}

export async function getFileDependencies(
  ctx: McpToolContext,
  input: { repoId: string; path: string },
) {
  return withOrgRls(ctx.db, ctx.orgId, async (tx) => {
    const snapshots = await tx
      .select()
      .from(codeSnapshot)
      .where(
        and(
          forOrg(codeSnapshot, ctx.orgId),
          eq(codeSnapshot.repoId, input.repoId),
          eq(codeSnapshot.status, "ready"),
        ),
      )
      .orderBy(desc(codeSnapshot.indexedAt))
      .limit(1);
    const snapshot = snapshots[0];
    if (!snapshot) {
      return jsonResult({ error: "No ready code index snapshot for this repository." });
    }

    const [metrics, outgoing, incoming, coupling] = await Promise.all([
      tx
        .select()
        .from(codeFileMetric)
        .where(
          and(
            forOrg(codeFileMetric, ctx.orgId),
            eq(codeFileMetric.snapshotId, snapshot.id),
            eq(codeFileMetric.path, input.path),
          ),
        )
        .limit(1),
      tx
        .select({
          targetPath: codeDependency.targetPath,
          externalName: codeDependency.externalName,
          kind: codeDependency.kind,
        })
        .from(codeDependency)
        .where(
          and(
            forOrg(codeDependency, ctx.orgId),
            eq(codeDependency.snapshotId, snapshot.id),
            eq(codeDependency.sourcePath, input.path),
          ),
        ),
      tx
        .select({
          sourcePath: codeDependency.sourcePath,
          kind: codeDependency.kind,
        })
        .from(codeDependency)
        .where(
          and(
            forOrg(codeDependency, ctx.orgId),
            eq(codeDependency.snapshotId, snapshot.id),
            eq(codeDependency.targetPath, input.path),
          ),
        ),
      tx
        .select({
          pathA: codeCoupling.pathA,
          pathB: codeCoupling.pathB,
          supportCount: codeCoupling.supportCount,
        })
        .from(codeCoupling)
        .where(
          and(
            forOrg(codeCoupling, ctx.orgId),
            eq(codeCoupling.repoId, input.repoId),
            sql`(${codeCoupling.pathA} = ${input.path} or ${codeCoupling.pathB} = ${input.path})`,
          ),
        )
        .orderBy(desc(codeCoupling.supportCount))
        .limit(20),
    ]);

    const metric = metrics[0];
    return jsonResult({
      path: input.path,
      metrics: metric
        ? {
            loc: metric.loc,
            cyclomaticComplexity: metric.cyclomaticComplexity,
            fanIn: metric.fanIn,
            fanOut: metric.fanOut,
            commits90d: metric.commits90d,
            authorCount: metric.authorCount,
          }
        : null,
      outgoing,
      incoming,
      coChangeCoupling: coupling,
    });
  });
}

export async function getBlastRadius(
  ctx: McpToolContext,
  input: { repoId: string; pullNumber?: number; paths?: string[] },
) {
  return withOrgRls(ctx.db, ctx.orgId, async (tx) => {
    if (input.pullNumber != null) {
      const prs = await tx
        .select()
        .from(pullRequest)
        .where(
          and(
            forOrg(pullRequest, ctx.orgId),
            eq(pullRequest.repoId, input.repoId),
            eq(pullRequest.number, input.pullNumber),
          ),
        )
        .limit(1);
      const pr = prs[0];
      if (!pr) return jsonResult({ error: "Pull request not found." });

      const impacts = await tx
        .select()
        .from(pullRequestImpact)
        .where(
          and(
            forOrg(pullRequestImpact, ctx.orgId),
            eq(pullRequestImpact.pullRequestId, pr.id),
            eq(pullRequestImpact.status, "ready"),
          ),
        )
        .orderBy(desc(pullRequestImpact.computedAt))
        .limit(1);
      const impact = impacts[0];
      if (impact) {
        return jsonResult({
          source: "cached_impact",
          pullNumber: input.pullNumber,
          riskLevel: impact.riskLevel,
          summary: impact.summaryJson,
          affectedFiles: impact.affectedFilesJson,
          newCycles: impact.newCyclesJson,
          affectedTests: impact.affectedTestsJson,
        });
      }

      const files = await tx
        .select({ path: pullRequestFile.path })
        .from(pullRequestFile)
        .where(and(forOrg(pullRequestFile, ctx.orgId), eq(pullRequestFile.pullRequestId, pr.id)));
      input = {
        ...input,
        paths: files.map((file) => file.path),
      };
    }

    const paths = input.paths ?? [];
    if (!paths.length) {
      return jsonResult({ error: "Provide pullNumber or a non-empty paths list." });
    }

    const snapshots = await tx
      .select()
      .from(codeSnapshot)
      .where(
        and(
          forOrg(codeSnapshot, ctx.orgId),
          eq(codeSnapshot.repoId, input.repoId),
          eq(codeSnapshot.status, "ready"),
        ),
      )
      .orderBy(desc(codeSnapshot.indexedAt))
      .limit(1);
    const snapshot = snapshots[0];
    if (!snapshot) {
      return jsonResult({ error: "No ready code index snapshot for this repository." });
    }

    const edges = await tx
      .select({
        sourcePath: codeDependency.sourcePath,
        targetPath: codeDependency.targetPath,
        typeOnly: codeDependency.typeOnly,
      })
      .from(codeDependency)
      .where(and(forOrg(codeDependency, ctx.orgId), eq(codeDependency.snapshotId, snapshot.id)));

    const result = computeBlastRadius({
      changedPaths: paths,
      edges: edges
        .filter((edge) => edge.targetPath)
        .map((edge) => ({
          sourcePath: edge.sourcePath,
          targetPath: edge.targetPath as string,
          typeOnly: Boolean(edge.typeOnly),
        })),
    });

    return jsonResult({
      source: "computed",
      changedPaths: paths,
      hop1: result.hop1,
      hop2: result.hop2,
      affectedTests: result.affectedTests,
      newCycles: result.newCycles,
      riskLevel: result.riskLevel,
      summary: result.summary,
    });
  });
}

export async function getCodeHotspots(
  ctx: McpToolContext,
  input: {
    repoId: string;
    rankBy?: "complexity" | "churn" | "loc" | "fan_in" | "knowledge_silo";
    limit?: number;
  },
) {
  const rankBy = input.rankBy ?? "complexity";
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);

  return withOrgRls(ctx.db, ctx.orgId, async (tx) => {
    const snapshots = await tx
      .select()
      .from(codeSnapshot)
      .where(
        and(
          forOrg(codeSnapshot, ctx.orgId),
          eq(codeSnapshot.repoId, input.repoId),
          eq(codeSnapshot.status, "ready"),
        ),
      )
      .orderBy(desc(codeSnapshot.indexedAt))
      .limit(1);
    const snapshot = snapshots[0];
    if (!snapshot) {
      return jsonResult({ error: "No ready code index snapshot for this repository." });
    }

    const files = await tx
      .select({
        path: codeFileMetric.path,
        loc: codeFileMetric.loc,
        cyclomaticComplexity: codeFileMetric.cyclomaticComplexity,
        commits90d: codeFileMetric.commits90d,
        authorCount: codeFileMetric.authorCount,
        fanIn: codeFileMetric.fanIn,
        fanOut: codeFileMetric.fanOut,
      })
      .from(codeFileMetric)
      .where(and(forOrg(codeFileMetric, ctx.orgId), eq(codeFileMetric.snapshotId, snapshot.id)));

    const scored = files
      .map((file) => {
        const knowledgeSilo =
          (file.authorCount ?? 0) <= 1 ? (file.commits90d ?? 0) + (file.loc ?? 0) / 50 : 0;
        const score =
          rankBy === "complexity"
            ? (file.cyclomaticComplexity ?? 0)
            : rankBy === "churn"
              ? (file.commits90d ?? 0)
              : rankBy === "loc"
                ? (file.loc ?? 0)
                : rankBy === "fan_in"
                  ? (file.fanIn ?? 0)
                  : knowledgeSilo;
        return { ...file, score, knowledgeSiloRisk: knowledgeSilo };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return jsonResult({
      rankBy,
      snapshotId: snapshot.id,
      hotspots: scored,
    });
  });
}

export async function getReviewAnalytics(
  ctx: McpToolContext,
  input: { repoId?: string; days?: number },
) {
  const days = Math.min(Math.max(input.days ?? 30, 1), 365);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const sinceDay = since.toISOString().slice(0, 10);

  return withOrgRls(ctx.db, ctx.orgId, async (tx) => {
    const metricFilter = input.repoId
      ? and(
          forOrg(pullRequestMetric, ctx.orgId),
          eq(pullRequestMetric.repoId, input.repoId),
          sql`${pullRequestMetric.readyAt} >= ${since}`,
        )
      : and(forOrg(pullRequestMetric, ctx.orgId), sql`${pullRequestMetric.readyAt} >= ${since}`);

    const metrics = await tx.select().from(pullRequestMetric).where(metricFilter);

    const firstReview = summarizeLatency(
      metrics
        .map((row) => row.timeToFirstHumanReviewSeconds)
        .filter((value): value is number => value != null),
    );
    const timeToMerge = summarizeLatency(
      metrics
        .map((row) => row.timeToMergeSeconds)
        .filter((value): value is number => value != null),
    );

    const dailyFilter = input.repoId
      ? and(
          forOrg(analyticsDaily, ctx.orgId),
          eq(analyticsDaily.repoId, input.repoId),
          sql`${analyticsDaily.day} >= ${sinceDay}`,
        )
      : and(forOrg(analyticsDaily, ctx.orgId), sql`${analyticsDaily.day} >= ${sinceDay}`);

    const daily = await tx.select().from(analyticsDaily).where(dailyFilter);
    const ciPass = daily.reduce(
      (acc, row) => {
        acc.pass += row.ciSuccesses ?? 0;
        acc.fail += row.ciFailures ?? 0;
        return acc;
      },
      { pass: 0, fail: 0 },
    );
    const ciTotal = ciPass.pass + ciPass.fail;

    const openPrs = await tx
      .select({
        authorLogin: pullRequest.authorLogin,
      })
      .from(pullRequest)
      .where(
        and(
          forOrg(pullRequest, ctx.orgId),
          input.repoId ? eq(pullRequest.repoId, input.repoId) : sql`true`,
          eq(pullRequest.state, "open"),
        ),
      );

    const workload = new Map<string, number>();
    for (const pr of openPrs) {
      const login = pr.authorLogin || "unknown";
      workload.set(login, (workload.get(login) ?? 0) + 1);
    }

    return jsonResult({
      days,
      repoId: input.repoId ?? null,
      prCount: metrics.length,
      timeToFirstReviewSeconds: firstReview,
      timeToMergeSeconds: timeToMerge,
      ciPassRate: ciTotal ? ciPass.pass / ciTotal : null,
      contributorWorkload: [...workload.entries()]
        .map(([login, openPullRequests]) => ({ login, openPullRequests }))
        .sort((a, b) => b.openPullRequests - a.openPullRequests)
        .slice(0, 20),
    });
  });
}

export async function detectBugs(
  ctx: McpToolContext,
  input: {
    repoId: string;
    scope?: "pr" | "paths" | "snapshot";
    pullNumber?: number;
    paths?: string[];
    commitSha?: string;
  },
) {
  const scope =
    input.scope ?? (input.pullNumber ? "pr" : input.paths?.length ? "paths" : "snapshot");
  await enqueueJobDeduped(ctx.db, {
    orgId: ctx.orgId,
    name: "code.bugscan",
    payload: {
      orgId: ctx.orgId,
      repoId: input.repoId,
      scope,
      pullNumber: input.pullNumber,
      paths: input.paths,
      commitSha: input.commitSha,
      force: false,
    },
    dedupeField: "repoId",
  });
  return jsonResult({
    status: "queued",
    job: "code.bugscan",
    repoId: input.repoId,
    scope,
  });
}

export async function listBugs(
  ctx: McpToolContext,
  input: {
    repoId?: string;
    language?: string;
    severity?: string;
    category?: string;
    status?: string;
    verifier?: string;
    limit?: number;
  },
) {
  const rows = await listBugDetections(ctx.db, {
    orgId: ctx.orgId,
    repoId: input.repoId,
    language: input.language,
    severity: input.severity,
    category: input.category,
    status: input.status,
    verifier: input.verifier,
    limit: input.limit,
  });
  return jsonResult({
    bugs: rows.map((row) => ({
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
      status: row.status,
      verifier: row.verifier,
      repoId: row.repoId,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export async function getBug(
  ctx: McpToolContext,
  input: { id?: string; slug?: string; repoId?: string },
) {
  if (!input.id && !input.slug) {
    return jsonResult({ error: "id or slug is required" });
  }
  const row = await getBugDetection(ctx.db, {
    orgId: ctx.orgId,
    id: input.id,
    slug: input.slug,
    repoId: input.repoId,
  });
  if (!row) return jsonResult({ error: "Bug not found" });
  return jsonResult({ bug: row });
}

export async function reportBug(
  ctx: McpToolContext,
  input: {
    repoId: string;
    finding: unknown;
  },
) {
  const parsed = reportBugInputSchema.safeParse(input.finding);
  if (!parsed.success) {
    return jsonResult({ error: "Invalid finding", issues: parsed.error.issues });
  }
  const gated = gateBugFindings([parsed.data]);
  if (gated.accepted.length === 0) {
    return jsonResult({
      error: "Finding failed evidence gate",
      reasons: gated.rejected[0]?.reasons ?? [],
    });
  }
  const accepted = gated.accepted[0];
  if (!accepted) {
    return jsonResult({ error: "Finding failed evidence gate" });
  }
  const row = await insertBugFinding(ctx.db, {
    orgId: ctx.orgId,
    repoId: input.repoId,
    finding: { ...accepted, status: parsed.data.status ?? "open" },
  });
  return jsonResult({ bug: row });
}

export async function updateBugStatusTool(
  ctx: McpToolContext,
  input: {
    id: string;
    status: "open" | "confirmed" | "fixed" | "false_positive" | "withdrawn";
  },
) {
  const row = await updateBugStatus(ctx.db, {
    orgId: ctx.orgId,
    id: input.id,
    status: input.status,
  });
  if (!row) return jsonResult({ error: "Bug not found" });
  return jsonResult({ bug: row });
}

export async function exportBugs(ctx: McpToolContext, input: { repoId?: string; status?: string }) {
  let repoFullName: string | undefined;
  const exportRepoId = input.repoId;
  if (exportRepoId) {
    const rows = await withOrgRls(ctx.db, ctx.orgId, async (tx) =>
      tx
        .select({ fullName: repo.fullName })
        .from(repo)
        .where(and(forOrg(repo, ctx.orgId), eq(repo.id, exportRepoId)))
        .limit(1),
    );
    repoFullName = rows[0]?.fullName;
  }
  const payload = await exportBugsJson(ctx.db, {
    orgId: ctx.orgId,
    repoId: input.repoId,
    repoFullName,
    status: input.status,
  });
  return jsonResult(payload);
}
