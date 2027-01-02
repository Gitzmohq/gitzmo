import {
  type DatabaseConnectionTestResult,
  testDatabaseConnectionWithClient,
  validateDatabaseUrlFormat,
} from "@gitzmo/config";
import postgres from "postgres";

export async function testDatabaseConnection(
  url: string,
  options?: { connectTimeoutSeconds?: number },
): Promise<DatabaseConnectionTestResult> {
  const format = validateDatabaseUrlFormat(url);
  if (!format.ok) {
    return { ok: false, error: format.error, reason: "format" };
  }
  return testDatabaseConnectionWithClient(url, (connectionString) =>
    postgres(connectionString, {
      max: 1,
      connect_timeout: options?.connectTimeoutSeconds ?? 8,
      idle_timeout: 2,
      prepare: false,
    }),
  );
}
