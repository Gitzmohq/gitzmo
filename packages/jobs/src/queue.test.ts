import { createDb } from "@gitzmo/db";
import { afterAll, describe, expect, it } from "vitest";
import { claimJobs, completeJob, enqueueJob } from "./queue";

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
    expect(claimed.some((job: { id: string }) => job.id === id)).toBe(true);
    await completeJob(db, id);
  });
});
