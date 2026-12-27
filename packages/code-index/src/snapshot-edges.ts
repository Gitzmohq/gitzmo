import { andForOrg, type Database } from "@gitzmo/db";
import { codeDependency, codeSnapshot } from "@gitzmo/db/schema";
import { and, desc, eq, isNotNull } from "drizzle-orm";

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
};

type DbExecutor = Pick<Database, "select">;

/** Load dependency edges from the newest ready snapshot for a repository. */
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
        eq(codeSnapshot.status, "ready"),
      ),
    )
    .orderBy(desc(codeSnapshot.indexedAt))
    .limit(1);

  const snapshot = snapshots[0];
  if (!snapshot) return null;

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
  };
}
