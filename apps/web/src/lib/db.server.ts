import { parseEnv } from "@gitzmo/config";
import { createDb, onDbPoolEvent } from "@gitzmo/db";

let cached: ReturnType<typeof createDb> | undefined;

export function getDb() {
  if (cached) return cached;
  const env = parseEnv(process.env);
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }
  cached = createDb(env.DATABASE_URL, {
    connect_timeout: 10,
    idle_timeout: 20,
    keep_alive: 30,
  });
  // Shared createDb pool: keep 'error' handled so idle drops never become uncaught.
  onDbPoolEvent(cached, "error", () => {});
  return cached;
}
