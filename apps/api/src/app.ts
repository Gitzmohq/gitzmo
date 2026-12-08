import { getServerTime, productName } from "@gitzmo/core";
import { createDb } from "@gitzmo/db";
import { readTools } from "@gitzmo/mcp";
import { createConsoleLogger } from "@gitzmo/observability";
import { Hono } from "hono";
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
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  const webhookSecret = options.webhookSecret ?? process.env.GITHUB_WEBHOOK_SECRET;
  const processInline =
    options.processInline ??
    (process.env.GITZMO_WEBHOOK_INLINE === "1" || process.env.NODE_ENV === "test");

  const db =
    options.db ??
    (databaseUrl ? createDb(databaseUrl, { max: 5, connect_timeout: 10 }) : undefined);

  app.get("/healthz", (c) => c.json({ ok: true, service: "api", product: productName }));
  app.get("/readyz", (c) =>
    c.json({ ok: Boolean(db), database: Boolean(db), webhooks: Boolean(webhookSecret) }),
  );

  app.get("/v1/meta", (c) =>
    c.json({
      product: productName,
      mcpReadTools: readTools,
      webhookPath: "/webhooks/github",
    }),
  );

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

  app.all("/mcp", (c) => c.json({ error: "MCP handler not wired in this scaffold" }, 501));

  return { app, db };
}
