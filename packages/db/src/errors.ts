/** Transient TCP/Postgres connection failures common with Neon scale-to-zero. */
const TRANSIENT_CODES = new Set(["ECONNRESET", "EPIPE", "ETIMEDOUT", "ECONNREFUSED", "57P01"]);

const TRANSIENT_MESSAGE =
  /econnreset|epipe|etimedout|econnrefused|connection terminated|connection ended unexpectedly|server closed the connection|cannot acquire a connection|57p01/i;

export function isTransientConnectionError(error: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as {
      code?: string;
      errno?: string | number;
      message?: string;
      cause?: unknown;
    };
    const code = record.code ?? (typeof record.errno === "string" ? record.errno : undefined);
    if (code && TRANSIENT_CODES.has(String(code))) return true;
    if (record.message && TRANSIENT_MESSAGE.test(record.message)) return true;
    current = record.cause;
  }
  if (typeof error === "string") return TRANSIENT_MESSAGE.test(error);
  return false;
}

/** True for idempotent SQL that is safe to retry once after a dead connection. */
export function isIdempotentReadSql(query: string): boolean {
  const normalized = query
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--.*$/gm, " ")
    .trim();
  const head = normalized.replace(/^\(+/, "").trimStart();
  return /^(select|with|show|explain|values|table)\b/i.test(head);
}

/**
 * Single retry for idempotent reads after a connection-level failure.
 * Do not use for writes or work inside an open transaction.
 */
export async function withConnectionRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!isTransientConnectionError(error)) throw error;
    return await operation();
  }
}
