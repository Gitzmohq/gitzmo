import { productName } from "@gitzmo/core";
import { readTools } from "@gitzmo/mcp";
import { createConsoleLogger } from "@gitzmo/observability";
import { serve } from "@hono/node-server";
import { Hono } from "hono";

const log = createConsoleLogger("api");
const app = new Hono();

app.get("/healthz", (c) => c.json({ ok: true, service: "api", product: productName }));
app.get("/readyz", (c) => c.json({ ok: true }));

app.get("/v1/meta", (c) =>
  c.json({
    product: productName,
    mcpReadTools: readTools,
  }),
);

app.post("/webhooks/github", async (c) => {
  // Signature verification and ingest land in a later pass.
  return c.json({ accepted: true }, 202);
});

app.all("/mcp", (c) => c.json({ error: "MCP handler not wired in this scaffold" }, 501));

const port = Number(process.env.PORT ?? 8787);

export { app, port };

const shouldListen =
  process.env.GITZMO_LISTEN === "1" ||
  process.env.SERVICE === "api" ||
  process.env.SERVICE === "all";

if (shouldListen) {
  serve({ fetch: app.fetch, port });
  log.info("api listening", { port });
} else {
  log.info("api module loaded", { port });
}
