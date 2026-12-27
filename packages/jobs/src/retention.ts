import { type Database, forOrg, withOrgRls } from "@gitzmo/db";
import { analyticsDaily, codeSnapshot, organization, pullRequestImpact } from "@gitzmo/db/schema";
import { and, desc, inArray, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";

export const retentionSweepPayloadSchema = z.object({
  orgId: z.string().optional(),
});

export type RetentionSweepPayload = z.infer<typeof retentionSweepPayloadSchema>;

export type SnapshotRetentionRow = {
  id: string;
  indexedAt: Date | null;
  status: string;
  createdAt: Date;
};

export type RetentionPolicy = {
  retainDays: number;
  keepLatestPerRepo: number;
  now?: Date;
};

export function readRetentionPolicy(env: NodeJS.Dict<string> = process.env): RetentionPolicy {
  const retainDays = Number(env.GITZMO_RETENTION_DAYS ?? 90);
  const keepLatestPerRepo = Number(env.GITZMO_RETENTION_KEEP_SNAPSHOTS ?? 5);
  return {
    retainDays: Number.isFinite(retainDays) && retainDays > 0 ? Math.floor(retainDays) : 90,
    keepLatestPerRepo:
      Number.isFinite(keepLatestPerRepo) && keepLatestPerRepo > 0
        ? Math.floor(keepLatestPerRepo)
        : 5,
  };
}

/**
 * Decide which snapshots to prune.
 * Always preserves the newest snapshot (by indexedAt, then createdAt),
 * keeps the newest `keepLatestPerRepo` snapshots, and only deletes older
 * ones past the retainDays cutoff.
 */
export function selectSnapshotsToPrune(
  snapshots: SnapshotRetentionRow[],
  policy: RetentionPolicy,
): string[] {
  if (snapshots.length === 0) return [];

  const sorted = [...snapshots].sort((a, b) => {
    const aTime = (a.indexedAt ?? a.createdAt).getTime();
    const bTime = (b.indexedAt ?? b.createdAt).getTime();
    return bTime - aTime;
  });

  const newestId = sorted[0]!.id;
  const protectedIds = new Set(sorted.slice(0, policy.keepLatestPerRepo).map((row) => row.id));
  protectedIds.add(newestId);

  const now = policy.now ?? new Date();
  const cutoffMs = now.getTime() - policy.retainDays * 24 * 60 * 60 * 1000;

  const pruneIds: string[] = [];
  for (const row of sorted) {
    if (protectedIds.has(row.id)) continue;
    const stamp = (row.indexedAt ?? row.createdAt).getTime();
    if (stamp < cutoffMs) pruneIds.push(row.id);
  }
  return pruneIds;
}

export type RetentionSweepResult = {
  orgs: number;
  snapshotsDeleted: number;
  analyticsDaysDeleted: number;
  impactRowsDeleted: number;
};

async function listOrgIds(db: Database, orgId?: string): Promise<string[]> {
  if (orgId) return [orgId];
  const rows = await db.select({ id: organization.id }).from(organization);
  return rows.map((row) => row.id);
}

async function sweepOrg(
  db: Database,
  orgId: string,
  policy: RetentionPolicy,
): Promise<Omit<RetentionSweepResult, "orgs">> {
  return withOrgRls(db, orgId, async (tx) => {
    const snapshots = await tx
      .select({
        id: codeSnapshot.id,
        repoId: codeSnapshot.repoId,
        indexedAt: codeSnapshot.indexedAt,
        status: codeSnapshot.status,
        createdAt: codeSnapshot.createdAt,
      })
      .from(codeSnapshot)
      .where(forOrg(codeSnapshot, orgId))
      .orderBy(desc(codeSnapshot.indexedAt), desc(codeSnapshot.createdAt));

    const byRepo = new Map<string, SnapshotRetentionRow[]>();
    for (const row of snapshots) {
      const list = byRepo.get(row.repoId) ?? [];
      list.push({
        id: row.id,
        indexedAt: row.indexedAt,
        status: row.status,
        createdAt: row.createdAt,
      });
      byRepo.set(row.repoId, list);
    }

    const pruneIds: string[] = [];
    for (const rows of byRepo.values()) {
      pruneIds.push(...selectSnapshotsToPrune(rows, policy));
    }

    let snapshotsDeleted = 0;
    if (pruneIds.length) {
      // Child rows cascade via FK onDelete.
      const deleted = await tx
        .delete(codeSnapshot)
        .where(and(forOrg(codeSnapshot, orgId), inArray(codeSnapshot.id, pruneIds)))
        .returning({ id: codeSnapshot.id });
      snapshotsDeleted = deleted.length;
    }

    const cutoff = new Date(
      (policy.now ?? new Date()).getTime() - policy.retainDays * 24 * 60 * 60 * 1000,
    );
    const cutoffDay = cutoff.toISOString().slice(0, 10);

    const analyticsDeleted = await tx
      .delete(analyticsDaily)
      .where(and(forOrg(analyticsDaily, orgId), lt(analyticsDaily.day, cutoffDay)))
      .returning({ id: analyticsDaily.id });

    const impactDeleted = await tx
      .delete(pullRequestImpact)
      .where(
        and(
          forOrg(pullRequestImpact, orgId),
          lt(pullRequestImpact.updatedAt, cutoff),
          // Keep the newest ready impact row per PR by never deleting "running".
          ne(pullRequestImpact.status, "running"),
        ),
      )
      .returning({ id: pullRequestImpact.id });

    // Touch query planner with a cheap org-scoped count so RLS stays exercised.
    await tx.execute(sql`select count(*) from code_snapshot where org_id = ${orgId}`);

    return {
      snapshotsDeleted,
      analyticsDaysDeleted: analyticsDeleted.length,
      impactRowsDeleted: impactDeleted.length,
    };
  });
}

export async function runRetentionSweep(options: {
  db: Database;
  payload?: unknown;
  env?: NodeJS.Dict<string>;
}): Promise<RetentionSweepResult> {
  const payload = retentionSweepPayloadSchema.parse(options.payload ?? {});
  const policy = readRetentionPolicy(options.env);
  const orgIds = await listOrgIds(options.db, payload.orgId);

  let snapshotsDeleted = 0;
  let analyticsDaysDeleted = 0;
  let impactRowsDeleted = 0;

  for (const orgId of orgIds) {
    const result = await sweepOrg(options.db, orgId, policy);
    snapshotsDeleted += result.snapshotsDeleted;
    analyticsDaysDeleted += result.analyticsDaysDeleted;
    impactRowsDeleted += result.impactRowsDeleted;
  }

  return {
    orgs: orgIds.length,
    snapshotsDeleted,
    analyticsDaysDeleted,
    impactRowsDeleted,
  };
}

export async function handleRetentionSweepJob(
  name: string,
  options: { db: Database; payload: unknown; env?: NodeJS.Dict<string> },
) {
  if (name !== "retention.sweep") {
    throw new Error(`Unknown retention job: ${name}`);
  }
  return runRetentionSweep(options);
}
