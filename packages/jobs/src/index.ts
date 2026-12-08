import { z } from "zod";

export const queueNames = [
  "webhook.ingest",
  "review.run",
  "review.post",
  "ci.explain",
  "sync.repo",
  "changelog.entry",
  "changelog.release",
  "retention.sweep",
  "deliveries.reconcile",
] as const;

export type QueueName = (typeof queueNames)[number];

export const reviewRunPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
  pullNumber: z.number().int().positive(),
  headSha: z.string().min(7),
});

export type ReviewRunPayload = z.infer<typeof reviewRunPayloadSchema>;
