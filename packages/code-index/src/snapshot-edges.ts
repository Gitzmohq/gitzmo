import { andForOrg, type Database } from "@gitzmo/db";
import { codeDependency, codeSnapshot } from "@gitzmo/db/schema";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { selectPreferredSnapshot, USABLE_SNAPSHOT_STATUSES } from "./snapshot-query";

/** Resolved internal dependency edge from a code snapshot. */
export type CodeDependencyEdge = {
  sourcePath: string;
  targetPath: string;
  typeOnly?: boolean;
};

export type SnapshotEdgesResult = {
  snapshotId: string;
  commitSha: string;
  edges: CodeDependencyEdge[];
  status: string;
  notice: string | null;
};

type DbExecutor = Pick<Database, "select">;

/** Load dependency edges from the newest ready (or partial) snapshot for a repository. */
export async function loadLatestReadySnapshotEdges(
  tx: DbExecutor,
  orgId: string,
  repoId: string,
): Promise<SnapshotEdgesResult | null> {
  const snapshots = await tx
    .select()
    .from(codeSnapshot)
    .where(
      andForOrg(
        codeSnapshot,
        orgId,
        eq(codeSnapshot.repoId, repoId),
        inArray(codeSnapshot.status, [...USABLE_SNAPSHOT_STATUSES]),
      ),
    )
    .orderBy(desc(codeSnapshot.indexedAt))
    .limit(24);

  const preferred = selectPreferredSnapshot(snapshots);
  if (!preferred) return null;
  const snapshot = preferred.snapshot;

  const rows = await tx
    .select({
      sourcePath: codeDependency.sourcePath,
      targetPath: codeDependency.targetPath,
      typeOnly: codeDependency.typeOnly,
    })
    .from(codeDependency)
    .where(
      and(
        andForOrg(codeDependency, orgId, eq(codeDependency.snapshotId, snapshot.id)),
        eq(codeDependency.resolution, "resolved"),
        isNotNull(codeDependency.targetPath),
      ),
    );

  const edges: CodeDependencyEdge[] = [];
  for (const row of rows) {
    if (!row.targetPath) continue;
    edges.push({
      sourcePath: row.sourcePath,
      targetPath: row.targetPath,
      typeOnly: row.typeOnly === 1,
    });
  }

  return {
    snapshotId: snapshot.id,
    commitSha: snapshot.commitSha,
    edges,
    status: snapshot.status,
    notice: preferred.notice,
  };
}
