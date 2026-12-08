/**
 * CI / local smoke after `pnpm db:migrate`.
 * Boots Better Auth against DATABASE_URL and hits get-session.
 */
import { createDb } from "@gitzmo/db";
import { createConsoleEmailSender } from "@gitzmo/email";
import { createRedactingAuthLogHandler } from "@gitzmo/observability";
import { createAuth } from "./server";

const databaseUrl = process.env.DATABASE_URL;
const secret = process.env.BETTER_AUTH_SECRET ?? "ci-boot-check-secret-32chars-min!";
const baseURL = process.env.BETTER_AUTH_URL ?? process.env.APP_URL ?? "http://localhost:3000";

if (!databaseUrl) {
  console.error("DATABASE_URL is required for auth boot check");
  process.exit(1);
}

const db = createDb(databaseUrl, { max: 1, connect_timeout: 10 });
const auth = createAuth({
  db,
  secret,
  baseURL,
  email: createConsoleEmailSender(),
  enableTanstackCookies: false,
  rateLimitStorage: "memory",
  useSecureCookies: false,
  logger: {
    level: "error",
    log: createRedactingAuthLogHandler("auth.boot"),
  },
});

const request = new Request(`${baseURL}/api/auth/get-session`, {
  method: "GET",
  headers: { Origin: baseURL },
});

const response = await auth.handler(request);
const body = await response.text();

if (!response.ok) {
  console.error(`get-session failed: ${response.status}\n${body}`);
  process.exit(1);
}

console.info(`auth boot check ok: get-session ${response.status}`);
process.exit(0);
