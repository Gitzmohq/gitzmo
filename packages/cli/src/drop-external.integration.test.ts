import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { dropExternalGitzmoSchema } from "./drop-external";

const databaseUrl = process.env.DATABASE_URL?.trim();
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function runMigrate() {
  const result = spawnSync("pnpm", ["--filter", "@gitzmo/db", "start:migrate"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "migrate failed");
  }
}

describe.skipIf(!databaseUrl)("dropExternalGitzmoSchema + migrate", () => {
  const clients: Array<ReturnType<typeof postgres>> = [];

  afterAll(async () => {
    await Promise.all(clients.map((c) => c.end({ timeout: 2 }).catch(() => undefined)));
  });

  it("clears drizzle migration history so migrate recreates tables", async () => {
    const url = databaseUrl;
    if (!url) throw new Error("DATABASE_URL is required for this test");
    runMigrate();

    const client = postgres(url, { max: 1 });
    clients.push(client);

    const before = await client.unsafe(
      `select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name = 'user'`,
    );
    expect(Number(before[0]?.n ?? 0)).toBe(1);

    const historyBefore = await client.unsafe(
      `select count(*)::int as n from "drizzle"."__drizzle_migrations"`,
    );
    expect(Number(historyBefore[0]?.n ?? 0)).toBeGreaterThan(0);

    await dropExternalGitzmoSchema(url);

    const afterDrop = await client.unsafe(
      `select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name = 'user'`,
    );
    expect(Number(afterDrop[0]?.n ?? 0)).toBe(0);

    const historyGone = await client.unsafe(
      `select count(*)::int as n from information_schema.tables where table_schema = 'drizzle' and table_name = '__drizzle_migrations'`,
    );
    expect(Number(historyGone[0]?.n ?? 0)).toBe(0);

    runMigrate();

    const afterMigrate = await client.unsafe(
      `select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name = 'user'`,
    );
    expect(Number(afterMigrate[0]?.n ?? 0)).toBe(1);
  });
});
