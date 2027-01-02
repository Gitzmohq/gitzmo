import { GITZMO_PUBLIC_TABLES } from "./gitzmo-tables";

function quoteIdent(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

/**
 * SQL statements that drop Gitzmo public tables and the real drizzle migration
 * history (`drizzle.__drizzle_migrations`), then the empty `drizzle` schema.
 * Kept as a list so tests can assert coverage without a live database.
 */
export function buildExternalDropStatements(): string[] {
  const statements: string[] = [];
  for (const table of GITZMO_PUBLIC_TABLES) {
    statements.push(`DROP TABLE IF EXISTS ${quoteIdent(table)} CASCADE`);
  }
  statements.push(`DROP TABLE IF EXISTS "drizzle"."__drizzle_migrations" CASCADE`);
  statements.push(`DROP SCHEMA IF EXISTS "drizzle" CASCADE`);
  return statements;
}

/**
 * Drop Gitzmo tables and drizzle migration history in one connection.
 * Does not DROP SCHEMA public. After this, `pnpm db:migrate` recreates tables.
 */
export async function dropExternalGitzmoSchema(databaseUrl: string): Promise<string[]> {
  const { default: postgres } = await import("postgres");
  const client = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
  const statements = buildExternalDropStatements();
  try {
    await client.begin(async (sql) => {
      for (const statement of statements) {
        await sql.unsafe(statement);
      }
    });
    return [...GITZMO_PUBLIC_TABLES, "drizzle.__drizzle_migrations", "schema drizzle"];
  } finally {
    await client.end({ timeout: 2 }).catch(() => undefined);
  }
}
