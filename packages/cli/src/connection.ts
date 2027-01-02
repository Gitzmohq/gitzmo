import { validateDatabaseUrlFormat } from "@gitzmo/config/database-url";
import postgres from "postgres";

export type ConnectionTestResult =
  | { ok: true }
  | { ok: false; error: string; reason: "format" | "connection" };

/**
 * Validate URL format, then run SELECT 1 with a short timeout.
 * Neon-style ?sslmode=require is honored by postgres.js via the URL.
 */
export async function testDatabaseConnection(
  url: string,
  options?: { connectTimeoutSeconds?: number },
): Promise<ConnectionTestResult> {
  const format = validateDatabaseUrlFormat(url);
  if (!format.ok) {
    return { ok: false, error: format.error, reason: "format" };
  }

  const connectTimeout = options?.connectTimeoutSeconds ?? 8;
  let client: ReturnType<typeof postgres> | undefined;
  try {
    client = postgres(url.trim(), {
      max: 1,
      connect_timeout: connectTimeout,
      idle_timeout: 2,
      prepare: false,
    });
    await client`select 1 as ok`;
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Never include the raw URL (may contain a password).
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
