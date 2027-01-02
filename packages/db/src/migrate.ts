import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveDatabaseUrl } from "@gitzmo/config/database-url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const packageDir = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(packageDir, "../../../.env");
if (existsSync(rootEnv) && typeof process.loadEnvFile === "function") {
  // Node loads .env without shell parsing, so values with `&` stay intact.
  process.loadEnvFile(rootEnv);
}

async function main() {
  const url = resolveDatabaseUrl(process.env);
  if (!url) {
    throw new Error(
      "DATABASE_URL is required to run migrations (or set POSTGRES_PASSWORD for bundled Postgres)",
    );
  }
  process.env.DATABASE_URL = url;
  const client = postgres(url, { max: 1 });
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: path.resolve(packageDir, "../drizzle") });
  await client.end();
  console.info("Migrations applied");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
