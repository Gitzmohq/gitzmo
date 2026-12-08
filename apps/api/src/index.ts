import { createConsoleLogger } from "@gitzmo/observability";
import { serve } from "@hono/node-server";
import { createApiApp } from "./app";

const log = createConsoleLogger("api");
const port = Number(process.env.PORT ?? 8787);

const { app } = createApiApp({
  processInline: process.env.GITZMO_WEBHOOK_INLINE === "1",
});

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
