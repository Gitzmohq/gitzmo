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
  trigger: z.enum(["webhook", "mention", "manual"]).default("webhook"),
  reviewRunId: z.string().optional(),
});

export type ReviewRunPayload = z.infer<typeof reviewRunPayloadSchema>;

export const reviewPostPayloadSchema = z.object({
  orgId: z.string(),
  reviewRunId: z.string(),
});

export type ReviewPostPayload = z.infer<typeof reviewPostPayloadSchema>;

export const syncRepoPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
});

export type SyncRepoPayload = z.infer<typeof syncRepoPayloadSchema>;

export const webhookIngestPayloadSchema = z.object({
  deliveryId: z.string(),
});

export type WebhookIngestPayload = z.infer<typeof webhookIngestPayloadSchema>;

export { claimJobs, completeJob, enqueueJob, failJob } from "./queue";
