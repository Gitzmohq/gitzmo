import { createId } from "@gitzmo/core";
import { jobQueue } from "@gitzmo/db/schema";
import { and, asc, eq, lte, sql } from "drizzle-orm";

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

/** Claim up to `limit` queued jobs using a short transaction. */
export async function claimJobs(db: any, limit = 5) {
  return db.transaction(async (tx: any) => {
    const rows = await tx
      .select()
      .from(jobQueue)
      .where(and(eq(jobQueue.status, "queued"), lte(jobQueue.runAt, new Date())))
      .orderBy(asc(jobQueue.runAt))
      .limit(limit)
      .for("update", { skipLocked: true });

    const claimed = [];
    for (const row of rows) {
      await tx
        .update(jobQueue)
        .set({
          status: "processing",
          lockedAt: new Date(),
          attempts: sql`${jobQueue.attempts} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(jobQueue.id, row.id));
      claimed.push(row);
    }
    return claimed as Array<{
      id: string;
      orgId: string | null;
      name: string;
      payload: string;
      attempts: number;
    }>;
  });
}

export async function completeJob(db: any, id: string) {
  await db
    .update(jobQueue)
    .set({ status: "done", lockedAt: null, updatedAt: new Date(), lastError: null })
    .where(eq(jobQueue.id, id));
}

export async function failJob(db: any, id: string, error: string, requeue = false) {
  await db
    .update(jobQueue)
    .set({
      status: requeue ? "queued" : "failed",
      lockedAt: null,
      lastError: error.slice(0, 2000),
      runAt: requeue ? new Date(Date.now() + 15_000) : new Date(),
      updatedAt: new Date(),
    })
    .where(eq(jobQueue.id, id));
}
