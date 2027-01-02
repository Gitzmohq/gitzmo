import { createId } from "@gitzmo/core";
import { jobQueue } from "@gitzmo/db/schema";
import { and, asc, eq, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm";

export async function enqueueJob(
  db: any,
  input: { name: string; payload: Record<string, unknown>; orgId?: string | null; runAt?: Date },
) {
  const id = createId("job");
  const now = new Date();
  await db.insert(jobQueue).values({
    id,
    orgId: input.orgId ?? null,
    name: input.name,
    payload: JSON.stringify(input.payload),
    status: "queued",
    attempts: 0,
    runAt: input.runAt ?? now,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

/**
 * Enqueue only when no matching queued/processing job exists for the same
 * name + orgId + dedupeKey extracted from payload (default: repoId).
 */
export async function enqueueJobDeduped(
  db: any,
  input: {
    name: string;
    payload: Record<string, unknown>;
    orgId?: string | null;
    runAt?: Date;
    /** Payload field used for dedupe. Defaults to repoId. */
    dedupeField?: string;
  },
) {
  const dedupeField = input.dedupeField ?? "repoId";
  const dedupeValue = input.payload[dedupeField];
  if (typeof dedupeValue !== "string" || !dedupeValue) {
    return enqueueJob(db, input);
  }

  const existing = await db
    .select({ id: jobQueue.id, payload: jobQueue.payload })
    .from(jobQueue)
    .where(
      and(
        eq(jobQueue.name, input.name),
        input.orgId ? eq(jobQueue.orgId, input.orgId) : sql`true`,
        inArray(jobQueue.status, ["queued", "processing"]),
      ),
    )
    .limit(50);

  for (const row of existing) {
    try {
      const parsed = JSON.parse(row.payload) as Record<string, unknown>;
      if (parsed[dedupeField] === dedupeValue) {
        return row.id as string;
      }
    } catch {
      // Ignore malformed payloads and continue.
    }
  }

  return enqueueJob(db, input);
}

export type ClaimJobsOptions = {
  /** Exclude job names (e.g. heavy index jobs) from this claim. */
  excludeNames?: readonly string[];
  /** Only claim these job names. */
  includeNames?: readonly string[];
};

/** Claim up to `limit` queued jobs using a short transaction. */
export async function claimJobs(db: any, limit = 5, options: ClaimJobsOptions = {}) {
  return db.transaction(async (tx: any) => {
    const conditions = [eq(jobQueue.status, "queued"), lte(jobQueue.runAt, new Date())];
    if (options.excludeNames?.length) {
      conditions.push(notInArray(jobQueue.name, [...options.excludeNames]));
    }
    if (options.includeNames?.length) {
      conditions.push(inArray(jobQueue.name, [...options.includeNames]));
    }

    const rows = await tx
      .select()
      .from(jobQueue)
      .where(and(...conditions))
      .orderBy(asc(jobQueue.runAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    const claimed = [];
    for (const row of rows) {
      const lockedAt = new Date();
      const lockedBy = createId("claim");
      await tx
        .update(jobQueue)
        .set({
          status: "processing",
          lockedAt,
          lockedBy,
          attempts: sql`${jobQueue.attempts} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(jobQueue.id, row.id));
      claimed.push({ ...row, lockedAt, lockedBy });
    }
    return claimed as Array<{
      id: string;
      orgId: string | null;
      name: string;
      payload: string;
      attempts: number;
      lockedAt: Date | null;
      lockedBy: string | null;
    }>;
  });
}

function claimOwnership(id: string, lockedBy?: string | null) {
  const conditions = [eq(jobQueue.id, id), eq(jobQueue.status, "processing")];
  if (lockedBy) {
    conditions.push(eq(jobQueue.lockedBy, lockedBy));
  }
  return and(...conditions);
}

/**
 * Mark a claimed job done only while this worker still owns the processing row.
 * If completeJob committed and the response was lost, a later fail/requeue is a no-op
 * because status is no longer `processing`. `lockedBy` is the claim token from claimJobs.
 */
export async function completeJob(db: any, id: string, lockedBy?: string | null) {
  await db
    .update(jobQueue)
    .set({
      status: "done",
      lockedAt: null,
      lockedBy: null,
      updatedAt: new Date(),
      lastError: null,
    })
    .where(claimOwnership(id, lockedBy));
}

export async function failJob(
  db: any,
  id: string,
  error: string,
  requeue = false,
  lockedBy?: string | null,
) {
  await db
    .update(jobQueue)
    .set({
      status: requeue ? "queued" : "failed",
      lockedAt: null,
      lockedBy: null,
      lastError: error.slice(0, 2000),
      runAt: requeue ? new Date(Date.now() + 15_000) : new Date(),
      updatedAt: new Date(),
    })
    .where(claimOwnership(id, lockedBy));
}

/** Default age before a processing lock is treated as orphaned. */
export const DEFAULT_STALE_JOB_MS = 30 * 60 * 1000;

/**
 * Re-queue jobs stuck in processing longer than `staleMs`.
 * Pass `staleMs: 0` on worker start so any orphaned processing row is requeued
 * immediately after a crash or container restart.
 * Returns the number of recovered rows.
 */
export async function recoverStuckJobs(db: any, staleMs = DEFAULT_STALE_JOB_MS) {
  const cutoff = new Date(Date.now() - staleMs);
  const stuck = await db
    .select({ id: jobQueue.id })
    .from(jobQueue)
    .where(
      and(
        eq(jobQueue.status, "processing"),
        // Treat null lockedAt as immediately stale so crash mid-claim cannot strand work.
        or(isNull(jobQueue.lockedAt), lte(jobQueue.lockedAt, cutoff)),
      ),
    )
    .limit(100);
  if (!stuck.length) return 0;
  for (const row of stuck) {
    await db
      .update(jobQueue)
      .set({
        status: "queued",
        lockedAt: null,
        lockedBy: null,
        lastError: "Recovered stuck processing job",
        runAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(jobQueue.id, row.id), eq(jobQueue.status, "processing")));
  }
  return stuck.length;
}
