import { parseEnv } from "@gitzmo/config";
import { createDb } from "@gitzmo/db";

let cached: ReturnType<typeof createDb> | undefined;

export function getDb() {
  if (cached) return cached;
  const env = parseEnv(process.env);
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }
  cached = createDb(env.DATABASE_URL);
  return cached;
}
