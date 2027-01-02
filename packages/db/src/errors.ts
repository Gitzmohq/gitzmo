/** Transient TCP/Postgres connection failures common with Neon scale-to-zero. */
const TRANSIENT_CODES = new Set([
  "ECONNRESET",
  "EPIPE",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNABORTED",
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
  "CONNECTION_CLOSED",
  "CONNECT_TIMEOUT",
  "CONNECTION_DESTROYED",
]);

const TRANSIENT_MESSAGE =
  /econnreset|epipe|etimedout|econnrefused|enotfound|eai_again|connection terminated|connection ended unexpectedly|connection closed|server closed the connection|cannot acquire a connection|terminating connection due to administrator command|admin[_ ]shutdown|cannot[_ ]connect[_ ]now|connect[_ ]timeout|connection[_ ]destroyed|connection[_ ]closed|too many connections|max client connections|remaining connection slots|the database system is (starting|shutting|in recovery)|broken pipe|socket hang up|read econnreset|write econnreset|57p0[123]|08[0-9a-z]{3}/i;

function readErrorCode(record: {
  code?: string;
  errno?: string | number;
  severity?: string;
}): string | undefined {
  if (record.code != null && String(record.code).length > 0) return String(record.code);
  if (typeof record.errno === "string" && record.errno.length > 0) return record.errno;
  if (typeof record.errno === "number") return String(record.errno);
  return undefined;
}

function isTransientCode(code: string | undefined): boolean {
  if (!code) return false;
  if (TRANSIENT_CODES.has(code)) return true;
  // Class 08: connection_exception (08000, 08003, 08006, 08P01, ...)
  if (/^08[0-9A-Z]{3}$/i.test(code)) return true;
  return false;
}

/** Walk drizzle/postgres.js error chains and return the first useful code. */
export function connectionErrorCode(error: unknown): string | undefined {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as {
      code?: string;
      errno?: string | number;
      cause?: unknown;
    };
    const code = readErrorCode(record);
    if (code) return code;
    current = record.cause;
  }
  return undefined;
}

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
    if (isTransientCode(readErrorCode(record))) return true;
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

export type ReconnectBackoffOptions = {
  /** Initial delay for the first failure. Default 500ms. */
  baseMs?: number;
  /** Cap for the exponential delay (before jitter). Default 30s. */
  maxMs?: number;
  /** Max random jitter added to the delay. Default 250ms. */
  jitterMs?: number;
  /** Injectable RNG for tests. */
  random?: () => number;
};

/**
 * Capped exponential backoff with jitter for DB reconnect loops.
 * `consecutiveFailures` should be 1 after the first failure.
 */
export function reconnectBackoffMs(
  consecutiveFailures: number,
  options?: ReconnectBackoffOptions,
): number {
  const baseMs = options?.baseMs ?? 500;
  const maxMs = options?.maxMs ?? 30_000;
  const jitterMs = options?.jitterMs ?? 250;
  const random = options?.random ?? Math.random;
  const attempt = Math.max(1, Math.floor(consecutiveFailures));
  const exp = Math.min(maxMs, baseMs * 2 ** (attempt - 1));
  const jitter = Math.floor(random() * Math.max(0, jitterMs));
  return exp + jitter;
}
