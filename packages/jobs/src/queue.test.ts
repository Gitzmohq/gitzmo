import { createDb } from "@gitzmo/db";
import { jobQueue } from "@gitzmo/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { claimJobs, completeJob, enqueueJob, failJob, recoverStuckJobs } from "./queue";

const databaseUrl = process.env.DATABASE_URL;

describe.runIf(Boolean(databaseUrl))("job queue", () => {
  const db = createDb(databaseUrl!, { max: 1, connect_timeout: 10 });

  afterAll(async () => {
    // Connection pool exits with process.
  });

  it("enqueues and claims a job", async () => {
    const id = await enqueueJob(db, {
      name: "sync.repo",
      payload: { orgId: "org_test", repoId: "repo_test" },
    });
    const claimed = await claimJobs(db, 5);
    const job = claimed.find((row: { id: string }) => row.id === id);
    expect(job).toBeTruthy();
    await completeJob(db, id, job?.lockedBy);
  });

  it("does not requeue a job after completeJob already committed", async () => {
    const id = await enqueueJob(db, {
      name: "sync.repo",
      payload: { orgId: "org_test", repoId: "repo_lost_ack" },
    });
    const claimed = await claimJobs(db, 5);
    const job = claimed.find((row: { id: string }) => row.id === id);
    expect(job).toBeTruthy();
    await completeJob(db, id, job?.lockedBy);
    await failJob(db, id, "Connection terminated unexpectedly", true, job?.lockedBy);

    const rows = await db
      .select({ status: jobQueue.status })
      .from(jobQueue)
      .where(eq(jobQueue.id, id))
      .limit(1);
    expect(rows[0]?.status).toBe("done");
  });

  it("requeues orphaned processing jobs when staleMs is 0", async () => {
    const id = await enqueueJob(db, {
      name: "code.index",
      payload: { orgId: "org_test", repoId: "repo_recover" },
    });
    const claimed = await claimJobs(db, 5, { includeNames: ["code.index"] });
    expect(claimed.some((job: { id: string }) => job.id === id)).toBe(true);

    const recovered = await recoverStuckJobs(db, 0);
    expect(recovered).toBeGreaterThanOrEqual(1);

    const rows = await db
      .select({ status: jobQueue.status, lastError: jobQueue.lastError })
      .from(jobQueue)
      .where(eq(jobQueue.id, id))
      .limit(1);
    expect(rows[0]?.status).toBe("queued");
    expect(rows[0]?.lastError).toContain("Recovered stuck processing job");

    const claimedAgain = await claimJobs(db, 5, { includeNames: ["code.index"] });
    const recoveredJob = claimedAgain.find((job: { id: string }) => job.id === id);
    await completeJob(db, id, recoveredJob?.lockedBy);
  });
});
