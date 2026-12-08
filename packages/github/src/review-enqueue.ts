import { createId } from "@gitzmo/core";
import { jobQueue } from "@gitzmo/db/schema";
import { enqueueJob } from "@gitzmo/jobs";

export type ReviewTrigger = "webhook" | "mention" | "manual";

export async function enqueueReviewRun(
  db: any,
  input: {
    orgId: string;
    repoId: string;
    pullNumber: number;
    headSha: string;
    trigger?: ReviewTrigger;
    reviewRunId?: string;
  },
) {
  const payload = {
    orgId: input.orgId,
    repoId: input.repoId,
    pullNumber: input.pullNumber,
    headSha: input.headSha,
    trigger: input.trigger ?? "webhook",
    reviewRunId: input.reviewRunId,
  };
  return enqueueJob(db, {
    name: "review.run",
    orgId: input.orgId,
    payload,
  });
}

/** Low-level insert used inside webhook transactions when enqueueJob helper is unavailable. */
export async function insertReviewRunJob(
  tx: any,
  input: {
    orgId: string;
    repoId: string;
    pullNumber: number;
    headSha: string;
    trigger?: ReviewTrigger;
  },
) {
  const now = new Date();
  await tx.insert(jobQueue).values({
    id: createId("job"),
    orgId: input.orgId,
    name: "review.run",
    payload: JSON.stringify({
      orgId: input.orgId,
      repoId: input.repoId,
      pullNumber: input.pullNumber,
      headSha: input.headSha,
      trigger: input.trigger ?? "webhook",
    }),
    status: "queued",
    attempts: 0,
    runAt: now,
    createdAt: now,
    updatedAt: now,
  });
}
