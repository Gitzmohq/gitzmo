import { parseEnv, resolveDatabaseUrl } from "@gitzmo/config";
import { createDb } from "@gitzmo/db";

let cached: ReturnType<typeof createDb> | undefined;

export function getDb() {
  if (cached) return cached;
  const resolved = resolveDatabaseUrl(process.env);
  if (resolved) process.env.DATABASE_URL = resolved;
  const env = parseEnv(process.env);
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }
  cached = createDb(env.DATABASE_URL, {
    connect_timeout: 10,
    idle_timeout: 20,
    keep_alive: 30,
  });
  return cached;
}
