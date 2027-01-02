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
  "analytics.backfill",
  "analytics.rollup",
  "code.index",
  "code.impact",
  "code.explain",
  "code.bugscan",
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

export const analyticsBackfillPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string().optional(),
  sinceDays: z.number().int().positive().max(730).default(180),
});

export type AnalyticsBackfillPayload = z.infer<typeof analyticsBackfillPayloadSchema>;

export const analyticsRollupPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
  pullRequestId: z.string().optional(),
  sinceDays: z.number().int().positive().max(730).optional(),
});

export type AnalyticsRollupPayload = z.infer<typeof analyticsRollupPayloadSchema>;

export const codeIndexPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
  commitSha: z.string().min(7).optional(),
  trigger: z.enum(["manual", "push", "sync"]).default("manual"),
  /** Force a full redo even when a snapshot already exists for the commit. */
  force: z.boolean().default(false),
});

export type CodeIndexPayload = z.infer<typeof codeIndexPayloadSchema>;

export const codeImpactPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
  pullNumber: z.number().int().positive(),
  headSha: z.string().min(7),
  baseSha: z.string().min(7).optional(),
  pullRequestId: z.string().optional(),
});

export type CodeImpactPayload = z.infer<typeof codeImpactPayloadSchema>;

export const codeExplainPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
  snapshotId: z.string().optional(),
  scopeType: z.enum(["repo", "folder", "file", "architecture"]),
  scopePath: z.string().default(""),
  /** Force regeneration even when a ready cache row exists. */
  force: z.boolean().default(false),
  explanationId: z.string().optional(),
});

export type CodeExplainPayload = z.infer<typeof codeExplainPayloadSchema>;

export const codeBugscanPayloadSchema = z.object({
  orgId: z.string(),
  repoId: z.string(),
  /** pr | paths | snapshot */
  scope: z.enum(["pr", "paths", "snapshot"]).default("snapshot"),
  pullNumber: z.number().int().positive().optional(),
  paths: z.array(z.string().min(1)).max(40).optional(),
  commitSha: z.string().min(7).optional(),
  force: z.boolean().default(false),
});

export type CodeBugscanPayload = z.infer<typeof codeBugscanPayloadSchema>;

/** Job names that should not starve webhook or review processing. */
export const HEAVY_JOB_NAMES = [
  "code.index",
  "code.impact",
  "code.explain",
  "code.bugscan",
] as const;

export function isHeavyJobName(name: string): boolean {
  return (HEAVY_JOB_NAMES as readonly string[]).includes(name);
}

export {
  claimJobs,
  completeJob,
  DEFAULT_STALE_JOB_MS,
  enqueueJob,
  enqueueJobDeduped,
  failJob,
  recoverStuckJobs,
} from "./queue";
export {
  handleRetentionSweepJob,
  type RetentionPolicy,
  type RetentionSweepPayload,
  type RetentionSweepResult,
  readRetentionPolicy,
  retentionSweepPayloadSchema,
  runRetentionSweep,
  type SnapshotRetentionRow,
  selectSnapshotsToPrune,
} from "./retention";
