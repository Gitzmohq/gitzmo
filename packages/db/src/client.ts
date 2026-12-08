import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index";

export type Database = ReturnType<typeof createDb>;

export function createDb(
  connectionString: string,
  options?: { max?: number; connect_timeout?: number },
) {
  const client = postgres(connectionString, {
    max: options?.max ?? 10,
    prepare: false,
    connect_timeout: options?.connect_timeout,
  });
  return drizzle(client, { schema });
}

export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Second wall for tenant isolation: assume least-privilege `gitzmo_app`
 * (FORCE RLS) and set the local GUC used by policies.
 * Call at the start of each org-scoped request transaction.
 * Migrations / webhook ingest may run as the table owner instead.
 */
export async function withOrgRls<T>(
  db: Database,
  orgId: string,
  fn: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role gitzmo_app`);
    await tx.execute(sql`select set_config('app.org_id', ${orgId}, true)`);
    return fn(tx);
  });
}
