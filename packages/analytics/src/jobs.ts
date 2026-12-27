import type { KeyEncryptionKey } from "@gitzmo/crypto";
import type { Database } from "@gitzmo/db";
import type { GitHubAppConfig } from "@gitzmo/github";
import { analyticsBackfillPayloadSchema, analyticsRollupPayloadSchema } from "@gitzmo/jobs";
import { analyticsBackfill } from "./backfill";
import { rollupRepo } from "./rollup";

export {
  type AnalyticsBackfillPayload,
  type AnalyticsRollupPayload,
  analyticsBackfillPayloadSchema,
  analyticsRollupPayloadSchema,
} from "@gitzmo/jobs";

export type AnalyticsJobContext = {
  db: Database;
  payload: unknown;
  config?: GitHubAppConfig | null;
  kek?: KeyEncryptionKey | null;
  appSlug?: string;
};

export async function runAnalyticsBackfill(options: AnalyticsJobContext) {
  const payload = analyticsBackfillPayloadSchema.parse(options.payload);
  await analyticsBackfill({
    db: options.db,
    orgId: payload.orgId,
    repoId: payload.repoId,
    sinceDays: payload.sinceDays,
    config: options.config,
    kek: options.kek,
    appSlug: options.appSlug ?? options.config?.appSlug,
  });
  return { ok: true as const, orgId: payload.orgId, repoId: payload.repoId ?? null };
}

export async function runAnalyticsRollup(options: AnalyticsJobContext) {
  const payload = analyticsRollupPayloadSchema.parse(options.payload);
  await rollupRepo({
    db: options.db,
    orgId: payload.orgId,
    repoId: payload.repoId,
    pullRequestId: payload.pullRequestId,
    sinceDays: payload.sinceDays,
    appSlug: options.appSlug,
  });
  return {
    ok: true as const,
    orgId: payload.orgId,
    repoId: payload.repoId,
    pullRequestId: payload.pullRequestId ?? null,
  };
}

export const handleAnalyticsBackfill = runAnalyticsBackfill;
export const handleAnalyticsRollup = runAnalyticsRollup;

export async function handleAnalyticsJob(name: string, options: AnalyticsJobContext) {
  if (name === "analytics.backfill") return runAnalyticsBackfill(options);
  if (name === "analytics.rollup") return runAnalyticsRollup(options);
  throw new Error(`Unknown analytics job: ${name}`);
}
