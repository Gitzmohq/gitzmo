import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadKekFromEnv } from "@gitzmo/crypto";
import { createDb } from "@gitzmo/db";
import {
  assertGitHubAppConfig,
  backfillRepo,
  type GitHubAppConfig,
  processWebhookDelivery,
} from "@gitzmo/github";
import {
  claimJobs,
  completeJob,
  failJob,
  HEAVY_JOB_NAMES,
  handleRetentionSweepJob,
  queueNames,
  recoverStuckJobs,
  reviewRunPayloadSchema,
  syncRepoPayloadSchema,
  webhookIngestPayloadSchema,
} from "@gitzmo/jobs";
import { createConsoleLogger } from "@gitzmo/observability";
import {
  isFeatureJob,
  loadAnalyticsHandlers,
  loadBugDetectionHandlers,
  loadCodeIndexHandlers,
  loadExplainHandlers,
  loadImpactHandlers,
} from "./generated/features";
import { runReviewJob } from "./review-run";

const log = createConsoleLogger("worker");

export function listQueues() {
  return queueNames;
}

function loadGitHubConfig(): GitHubAppConfig | null {
  const config = {
    appId: process.env.GITHUB_APP_ID,
    privateKey: process.env.GITHUB_APP_PRIVATE_KEY,
    webhookSecret: process.env.GITHUB_WEBHOOK_SECRET,
    appSlug: process.env.GITHUB_APP_SLUG ?? "gitzmo-bot",
  };
  if (!config.appId || !config.privateKey || !config.webhookSecret) return null;
  assertGitHubAppConfig(config);
  return config;
}

async function dispatchFeatureJob(
  job: { id: string; name: string; payload: string },
  ctx: {
    db: ReturnType<typeof createDb>;
    githubConfig: GitHubAppConfig | null;
    kek: ReturnType<typeof loadKekFromEnv>;
  },
) {
  if (job.name.startsWith("analytics.")) {
    const handlers = await loadAnalyticsHandlers();
    if (!handlers) {
      log.warn("feature job skipped; analytics disabled", { name: job.name, id: job.id });
      return;
    }
    await handlers.handleAnalyticsJob(job.name, {
      db: ctx.db,
      payload: JSON.parse(job.payload),
      config: ctx.githubConfig,
      kek: ctx.kek,
      appSlug: ctx.githubConfig?.appSlug,
    });
    return;
  }

  if (job.name === "code.index") {
    const handlers = await loadCodeIndexHandlers();
    if (!handlers) {
      log.warn("feature job skipped; code-index disabled", { name: job.name, id: job.id });
      return;
    }
    await handlers.handleCodeIndexJob(job.name, {
      db: ctx.db,
      payload: JSON.parse(job.payload),
      config: ctx.githubConfig,
      kek: ctx.kek,
    });
    return;
  }

  if (job.name === "code.impact") {
    const handlers = await loadImpactHandlers();
    if (!handlers) {
      log.warn("feature job skipped; impact disabled", { name: job.name, id: job.id });
      return;
    }
    await handlers.handleCodeImpactJob(job.name, {
      db: ctx.db,
      payload: JSON.parse(job.payload),
      config: ctx.githubConfig,
      kek: ctx.kek,
    });
    return;
  }

  if (job.name === "code.explain") {
    const handlers = await loadExplainHandlers();
    if (!handlers) {
      log.warn("feature job skipped; explain disabled", { name: job.name, id: job.id });
      return;
    }
    await handlers.handleCodeExplainJob(job.name, {
      db: ctx.db,
      payload: JSON.parse(job.payload),
      config: ctx.githubConfig,
      kek: ctx.kek,
    });
    return;
  }

  if (job.name === "code.bugscan") {
    const handlers = await loadBugDetectionHandlers();
    if (!handlers) {
      log.warn("feature job skipped; bug-detection disabled", { name: job.name, id: job.id });
      return;
    }
    await handlers.handleCodeBugscanJob(job.name, {
      db: ctx.db,
      payload: JSON.parse(job.payload),
      config: ctx.githubConfig,
      kek: ctx.kek,
    });
    return;
  }

  log.warn("unknown feature job skipped", { name: job.name, id: job.id });
}

async function processJob(
  db: ReturnType<typeof createDb>,
  job: {
    id: string;
    orgId: string | null;
    name: string;
    payload: string;
    attempts: number;
  },
  githubConfig: GitHubAppConfig | null,
  kek: ReturnType<typeof loadKekFromEnv>,
) {
  try {
    if (job.name === "webhook.ingest") {
      const payload = webhookIngestPayloadSchema.parse(JSON.parse(job.payload));
      const result = await processWebhookDelivery(db, payload.deliveryId, {
        appSlug: githubConfig?.appSlug,
      });
      if (!result.ok) throw new Error(result.error ?? "webhook ingest failed");
    } else if (job.name === "sync.repo") {
      if (!githubConfig) throw new Error("GitHub App config missing for sync.repo");
      const payload = syncRepoPayloadSchema.parse(JSON.parse(job.payload));
      await backfillRepo({
        db,
        config: githubConfig,
        orgId: payload.orgId,
        repoId: payload.repoId,
        kek,
      });
    } else if (job.name === "review.run") {
      if (!githubConfig) throw new Error("GitHub App config missing for review.run");
      const payload = reviewRunPayloadSchema.parse(JSON.parse(job.payload));
      await runReviewJob({
        db,
        config: githubConfig,
        kek,
        payload,
      });
    } else if (job.name === "review.post") {
      log.warn("review.post is a no-op; posting runs with review.run", { id: job.id });
    } else if (job.name === "retention.sweep") {
      const result = await handleRetentionSweepJob(job.name, {
        db,
        payload: JSON.parse(job.payload),
      });
      log.info("retention.sweep complete", result);
    } else if (isFeatureJob(job.name)) {
      await dispatchFeatureJob(job, { db, githubConfig, kek });
    } else {
      log.warn("unknown job skipped", { name: job.name, id: job.id });
    }
    await completeJob(db, job.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log.error("job failed", { id: job.id, name: job.name, error: message });
    await failJob(db, job.id, message, job.attempts < 5);
  }
}

async function processOnce(db: ReturnType<typeof createDb>) {
  const githubConfig = loadGitHubConfig();
  const kek = loadKekFromEnv({
    GITZMO_KEK: process.env.GITZMO_KEK,
    GITZMO_KEK_ID: process.env.GITZMO_KEK_ID,
  });

  // Prefer webhooks and reviews so indexing never starves them.
  const lightJobs = await claimJobs(db, 4, { excludeNames: HEAVY_JOB_NAMES });
  for (const job of lightJobs) {
    await processJob(db, job, githubConfig, kek);
  }

  // At most one heavy code job per poll tick.
  const heavyJobs = await claimJobs(db, 1, { includeNames: HEAVY_JOB_NAMES });
  for (const job of heavyJobs) {
    await processJob(db, job, githubConfig, kek);
  }

  return lightJobs.length + heavyJobs.length;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for worker");
  }
  const db = createDb(databaseUrl, { max: 5, connect_timeout: 10 });
  log.info("worker started", { queues: queueNames.length });

  // Any processing row left by a previous worker process is an orphan.
  try {
    const recoveredOnStart = await recoverStuckJobs(db, 0);
    if (recoveredOnStart > 0) {
      log.warn("recovered orphaned processing jobs on start", { recovered: recoveredOnStart });
    }
  } catch (error) {
    log.error("startup stuck job recovery failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const pollMs = Number(process.env.GITZMO_WORKER_POLL_MS ?? 2000);
  let ticks = 0;
  for (;;) {
    ticks += 1;
    if (ticks % 30 === 0) {
      try {
        const recovered = await recoverStuckJobs(db);
        if (recovered > 0) log.warn("recovered stuck jobs", { recovered });
      } catch (error) {
        log.error("stuck job recovery failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    const n = await processOnce(db);
    if (n === 0) {
      await new Promise((r) => setTimeout(r, pollMs));
    }
  }
}

log.info("worker module loaded", { queues: queueNames.length });

function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return false;
  }
}

const shouldRun =
  process.env.SERVICE === "worker" || process.env.SERVICE === "all" || isMainModule();

if (shouldRun) {
  main().catch((error) => {
    log.error("worker crashed", {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  });
}
