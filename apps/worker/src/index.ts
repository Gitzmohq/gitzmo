import { queueNames } from "@gitzmo/jobs";
import { createConsoleLogger } from "@gitzmo/observability";

const log = createConsoleLogger("worker");

export function listQueues() {
  return queueNames;
}

log.info("worker stub loaded", { queues: queueNames.length });

if (process.env.SERVICE === "worker" || process.env.SERVICE === "all") {
  log.info("pg-boss consumers not wired in this scaffold");
}
