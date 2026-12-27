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
  queueNames,
  reviewRunPayloadSchema,
  syncRepoPayloadSchema,
  webhookIngestPayloadSchema,
} from "@gitzmo/jobs";
import { createConsoleLogger } from "@gitzmo/observability";
import { isFeatureJob, loadAnalyticsHandlers } from "./generated/features";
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

async function processOnce(db: ReturnType<typeof createDb>) {
  const jobs = await claimJobs(db, 5);
  if (!jobs.length) return 0;

  const githubConfig = loadGitHubConfig();
  const kek = loadKekFromEnv({
    GITZMO_KEK: process.env.GITZMO_KEK,
    GITZMO_KEK_ID: process.env.GITZMO_KEK_ID,
  });

  for (const job of jobs) {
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
      } else if (isFeatureJob(job.name)) {
        const handlers = await loadAnalyticsHandlers();
        if (!handlers) {
          log.warn("feature job skipped; analytics disabled", { name: job.name, id: job.id });
        } else {
          await handlers.handleAnalyticsJob(job.name, {
            db,
            payload: JSON.parse(job.payload),
            config: githubConfig,
            kek,
            appSlug: githubConfig?.appSlug,
          });
        }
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
  return jobs.length;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for worker");
  }
  const db = createDb(databaseUrl, { max: 5, connect_timeout: 10 });
  log.info("worker started", { queues: queueNames.length });

  const pollMs = Number(process.env.GITZMO_WORKER_POLL_MS ?? 2000);
  for (;;) {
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
