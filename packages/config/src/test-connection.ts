import { validateDatabaseUrlFormat } from "./database-url";

export type DatabaseConnectionTestResult =
  | { ok: true }
  | { ok: false; error: string; reason: "format" | "connection" };

export type SqlClientFactory = (url: string) => {
  unsafe: (query: string) => Promise<unknown>;
  end: (options?: { timeout?: number }) => Promise<void>;
};

/** Generic message for UI / API consumers (does not distinguish refused, timeout, or non-Postgres). */
export const GENERIC_DATABASE_CONNECTION_ERROR =
  "Could not connect to the database. Check the URL and try again.";

/**
 * Validate URL format then run SELECT 1.
 * Pass a postgres.js-compatible factory so this package stays free of a hard DB dependency.
 */
export async function testDatabaseConnectionWithClient(
  url: string,
  createClient: SqlClientFactory,
  options?: { genericErrors?: boolean },
): Promise<DatabaseConnectionTestResult> {
  const format = validateDatabaseUrlFormat(url);
  if (!format.ok) {
    return { ok: false, error: format.error, reason: "format" };
  }

  let client: ReturnType<SqlClientFactory> | undefined;
  try {
    client = createClient(url.trim());
    await client.unsafe("select 1 as ok");
    return { ok: true };
  } catch (error) {
    if (options?.genericErrors) {
      return {
        ok: false,
        error: GENERIC_DATABASE_CONNECTION_ERROR,
        reason: "connection",
      };
    }
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      error: `Could not connect: ${message.replace(url, "[database-url]")}`,
      reason: "connection",
    };
  } finally {
    if (client) {
      await client.end({ timeout: 2 }).catch(() => undefined);
    }
  }
}
