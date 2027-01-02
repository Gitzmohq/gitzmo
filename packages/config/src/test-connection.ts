import { validateDatabaseUrlFormat } from "./database-url";

export type DatabaseConnectionTestResult =
  | { ok: true }
  | { ok: false; error: string; reason: "format" | "connection" };

export type SqlClientFactory = (url: string) => {
  unsafe: (query: string) => Promise<unknown>;
  end: (options?: { timeout?: number }) => Promise<void>;
};

/**
 * Validate URL format then run SELECT 1.
 * Pass a postgres.js-compatible factory so this package stays free of a hard DB dependency.
 */
export async function testDatabaseConnectionWithClient(
  url: string,
  createClient: SqlClientFactory,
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
