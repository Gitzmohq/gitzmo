import { resolveDatabaseUrl } from "@gitzmo/config/database-url";
import { getInstanceVersion, getServerTime, productName } from "@gitzmo/core";
import { createDb } from "@gitzmo/db";
import { handleMcpRequest, readTools } from "@gitzmo/mcp";
import { createConsoleLogger } from "@gitzmo/observability";
import { Hono } from "hono";
import { mountBugRoutes } from "./bugs";
import { hasBugDetection, hasMcp } from "./generated/features";
import { createGithubWebhookHandler } from "./webhooks/github";

const log = createConsoleLogger("api");

export type CreateApiAppOptions = {
  databaseUrl?: string;
  webhookSecret?: string;
  processInline?: boolean;
  db?: ReturnType<typeof createDb>;
};

export function createApiApp(options: CreateApiAppOptions = {}) {
  const app = new Hono();
  const databaseUrl =
    options.databaseUrl ?? resolveDatabaseUrl(process.env) ?? process.env.DATABASE_URL;
  if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
  const webhookSecret = options.webhookSecret ?? process.env.GITHUB_WEBHOOK_SECRET;
  const processInline =
    options.processInline ??
    (process.env.GITZMO_WEBHOOK_INLINE === "1" || process.env.NODE_ENV === "test");

  const db =
    options.db ??
    (databaseUrl
      ? createDb(databaseUrl, { max: 5, connect_timeout: 10, idle_timeout: 20, keep_alive: 30 })
      : undefined);

  app.get("/healthz", (c) => {
    const version = getInstanceVersion();
    return c.json({
      ok: true,
      service: "api",
      product: productName,
      version: version.version,
      gitSha: version.gitShaShort,
    });
  });
  app.get("/readyz", (c) =>
    c.json({ ok: Boolean(db), database: Boolean(db), webhooks: Boolean(webhookSecret) }),
  );

  app.get("/v1/meta", (c) => {
    const version = getInstanceVersion();
    return c.json({
      product: productName,
      version: version.version,
      gitSha: version.gitSha,
      gitShaShort: version.gitShaShort,
      buildTime: version.buildTime,
      githubRepo: version.githubRepo,
      githubRef: version.githubRef,
      mcpReadTools: readTools,
      webhookPath: "/webhooks/github",
    });
  });

  /** Tiny clock endpoint for the app shell server-time pill. */
  app.get("/v1/server-time", (c) => c.json(getServerTime()));

  if (db && webhookSecret) {
    app.post(
      "/webhooks/github",
      createGithubWebhookHandler({
        db,
        webhookSecret,
        processInline,
      }),
    );
  } else {
    app.post("/webhooks/github", (c) => {
      log.warn("webhook endpoint not configured");
      return c.json({ error: "webhook not configured" }, 503);
    });
  }

  app.all("/mcp", async (c) => {
    if (!hasMcp) {
      return c.json({ error: "MCP feature is disabled" }, 501);
    }
    if (!db) {
      return c.json({ error: "database not configured" }, 503);
    }
    return handleMcpRequest({ db, request: c.req.raw });
  });

  if (db && hasBugDetection) {
    mountBugRoutes(app, db);
  }

  return { app, db };
}
