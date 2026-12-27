import { forOrg, withOrgRls } from "@gitzmo/db";
import { codeFileMetric, codeSnapshot, repo } from "@gitzmo/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "#/lib/db.server";
import type { CodeHealthOverviewData } from "./overview-widget";

/** Server-side data loader referenced by `@gitzmo/features` codegen. */
export async function loadCodeHealthOverviewData(orgId: string): Promise<CodeHealthOverviewData> {
  const db = getDb();

  try {
    return await withOrgRls(db, orgId, async (tx) => {
      const repos = await tx
        .select({ id: repo.id, fullName: repo.fullName })
        .from(repo)
        .where(forOrg(repo, orgId));

      if (!repos.length) return { repos: [] };

      const snapshots = await tx
        .select()
        .from(codeSnapshot)
        .where(
          and(
            forOrg(codeSnapshot, orgId),
            inArray(
              codeSnapshot.repoId,
              repos.map((row) => row.id),
            ),
            eq(codeSnapshot.status, "ready"),
          ),
        )
        .orderBy(desc(codeSnapshot.indexedAt))
        .limit(50);

      const latestByRepo = new Map<string, (typeof snapshots)[number]>();
      for (const snap of snapshots) {
        if (!latestByRepo.has(snap.repoId)) latestByRepo.set(snap.repoId, snap);
      }

      const result: CodeHealthOverviewData["repos"] = [];
      for (const repoRow of repos) {
        const snap = latestByRepo.get(repoRow.id);
        if (!snap) continue;

        const hotspots = await tx
          .select({ path: codeFileMetric.path, commits90d: codeFileMetric.commits90d })
          .from(codeFileMetric)
          .where(and(forOrg(codeFileMetric, orgId), eq(codeFileMetric.snapshotId, snap.id)))
          .orderBy(desc(codeFileMetric.commits90d))
          .limit(3);

        result.push({
          repoId: repoRow.id,
          fullName: repoRow.fullName,
          grade: snap.healthGrade,
          cycleCount: snap.cycleCount,
          hotspots: hotspots.map((row) => row.path),
        });
      }

      result.sort((a, b) => {
        const gradeRank = (g: string | null) => ({ A: 0, B: 1, C: 2, D: 3, F: 4 })[g ?? ""] ?? 5;
        return gradeRank(b.grade) - gradeRank(a.grade) || b.cycleCount - a.cycleCount;
      });

      return { repos: result.slice(0, 8) };
    });
  } catch (error) {
    return {
      repos: [],
      error: error instanceof Error ? error.message : "Failed to load code health",
    };
  }
}
