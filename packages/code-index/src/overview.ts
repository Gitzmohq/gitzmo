import { type Database, forOrg, withOrgRls } from "@gitzmo/db";
import { codeFileMetric, codeSnapshot, repo } from "@gitzmo/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";

const HOTSPOT_LIMIT = 5;

export type CodeHealthRepoOverview = {
  repoId: string;
  fullName: string;
  grade: string | null;
  cycleCount: number;
  hotspots: string[];
};

export type CodeHealthOverview = {
  repos: CodeHealthRepoOverview[];
  error?: string;
};

export async function loadCodeHealthOverview(
  db: Database,
  orgId: string,
): Promise<CodeHealthOverview> {
  try {
    return await withOrgRls(db, orgId, async (tx) => {
      const repos = await tx
        .select({ id: repo.id, fullName: repo.fullName })
        .from(repo)
        .where(forOrg(repo, orgId));

      const result: CodeHealthRepoOverview[] = [];

      for (const row of repos) {
        const snapshots = await tx
          .select()
          .from(codeSnapshot)
          .where(and(forOrg(codeSnapshot, orgId), eq(codeSnapshot.repoId, row.id)))
          .orderBy(desc(codeSnapshot.indexedAt))
          .limit(1);

        const snap = snapshots[0];
        if (!snap) {
          result.push({
            repoId: row.id,
            fullName: row.fullName,
            grade: null,
            cycleCount: 0,
            hotspots: [],
          });
          continue;
        }

        const hotspots =
          snap.status === "ready" || snap.status === "partial"
            ? await loadHotspots(tx, orgId, snap.id)
            : [];

        result.push({
          repoId: row.id,
          fullName: row.fullName,
          grade: snap.healthGrade,
          cycleCount: snap.cycleCount,
          hotspots,
        });
      }

      return { repos: result };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { repos: [], error: message };
  }
}

async function loadHotspots(
  tx: Parameters<Parameters<typeof withOrgRls>[2]>[0],
  orgId: string,
  snapshotId: string,
): Promise<string[]> {
  const rows = await tx
    .select({ path: codeFileMetric.path })
    .from(codeFileMetric)
    .where(
      and(
        forOrg(codeFileMetric, orgId),
        eq(codeFileMetric.snapshotId, snapshotId),
        sql`${codeFileMetric.commits90d} >= 5`,
        sql`${codeFileMetric.cyclomaticComplexity} >= 15`,
      ),
    )
    .orderBy(desc(codeFileMetric.commits90d))
    .limit(HOTSPOT_LIMIT);

  return rows.map((r) => r.path);
}
