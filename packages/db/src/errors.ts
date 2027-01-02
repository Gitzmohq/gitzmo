/** SQLSTATEs that mean the connection or server cannot serve this query. */
const TRANSIENT_SQLSTATES = new Set([
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
  "53300", // too_many_connections
]);

/** Node socket / postgres.js driver codes. Checked on `code` / `errno` only. */
const DRIVER_CODES = new Set([
  "ECONNRESET",
  "EPIPE",
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ECONNABORTED",
  "CONNECTION_CLOSED",
  "CONNECTION_ENDED",
  "CONNECTION_DESTROYED",
  "CONNECT_TIMEOUT",
]);

const DNS_CODES = new Set(["ENOTFOUND", "EAI_AGAIN"]);

/** Specific postgres.js / libpq phrases. Never used to scan drizzle query params. */
const DRIVER_MESSAGE =
  /connection terminated|connection ended unexpectedly|server closed the connection|cannot acquire a connection|terminating connection due to administrator command|connection_closed|connection_ended|connection_destroyed|connect_timeout/i;

const registeredDbHosts = new Set<string>();

/** Record a DATABASE_URL host so DNS failures can be attributed to the DB client. */
export function registerDatabaseHost(host: string | undefined | null): void {
  if (!host) return;
  registeredDbHosts.add(host.trim().toLowerCase());
}

export function databaseHostFromUrl(connectionString: string): string | undefined {
  try {
    const normalized = connectionString.replace(/^postgres(ql)?:/i, "http:");
    const host = new URL(normalized).hostname;
    return host || undefined;
  } catch {
    return undefined;
  }
}

function isNodeErrnoName(code: string): boolean {
  // Node system errors (EPIPE, EPERM, EBADF, ...). Never a Postgres SQLSTATE.
  return /^E[A-Z]+$/i.test(code);
}

function isSqlState(code: string): boolean {
  return /^[0-9A-Z]{5}$/i.test(code) && !isNodeErrnoName(code);
}

function isTransientSqlState(code: string): boolean {
  if (TRANSIENT_SQLSTATES.has(code.toUpperCase())) return true;
  // Class 08: connection_exception (08000, 08003, 08006, 08P01, ...)
  return /^08[0-9A-Z]{3}$/i.test(code);
}

function readErrorCode(record: { code?: string; errno?: string | number }): string | undefined {
  if (record.code != null && String(record.code).length > 0) return String(record.code);
  if (typeof record.errno === "string" && record.errno.length > 0) return record.errno;
  return undefined;
}

/** postgres.js PostgresError objects carry a SQLSTATE on `code` plus `severity`. */
function isPostgresErrorRecord(record: Record<string, unknown>): boolean {
  if (record.name === "PostgresError") return true;
  if (typeof record.severity === "string" && record.severity.length > 0) return true;
  return false;
}

function walkErrorChain(error: unknown): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    out.push(current as Record<string, unknown>);
    current = (current as { cause?: unknown }).cause;
  }
  return out;
}

function findSqlState(error: unknown): string | undefined {
  for (const record of walkErrorChain(error)) {
    if (!isPostgresErrorRecord(record)) continue;
    const code = readErrorCode(record as { code?: string; errno?: string | number });
    if (code && isSqlState(code)) return code;
  }
  return undefined;
}

function isDrizzleQueryWrapper(message: string): boolean {
  return /^Failed query:/i.test(message) || /\nparams:/i.test(message);
}

function hostFromRecord(record: Record<string, unknown>): string | undefined {
  for (const key of ["hostname", "address", "host"] as const) {
    const value = record[key];
    if (typeof value === "string" && value.length > 0) return value.toLowerCase();
  }
  return undefined;
}

function originatedFromDbClient(error: unknown): boolean {
  for (const record of walkErrorChain(error)) {
    const host = hostFromRecord(record);
    if (host && registeredDbHosts.has(host)) return true;
    const stack = record.stack;
    if (typeof stack === "string" && /[/\\]postgres[/\\]|node_modules[/\\]postgres/.test(stack)) {
      return true;
    }
  }
  return false;
}

/** Walk drizzle/postgres.js error chains and return the first useful code. */
export function connectionErrorCode(error: unknown): string | undefined {
  const sqlState = findSqlState(error);
  if (sqlState) return sqlState;
  for (const record of walkErrorChain(error)) {
    const code = readErrorCode(record as { code?: string; errno?: string | number });
    if (code) return code;
  }
  return undefined;
}

export function isTransientConnectionError(error: unknown): boolean {
  const sqlState = findSqlState(error);
  if (sqlState) return isTransientSqlState(sqlState);

  for (const record of walkErrorChain(error)) {
    const code = readErrorCode(record as { code?: string; errno?: string | number });
    if (code && DRIVER_CODES.has(code)) return true;
    if (code && DNS_CODES.has(code) && originatedFromDbClient(error)) return true;

    const message = typeof record.message === "string" ? record.message : undefined;
    if (message && !isDrizzleQueryWrapper(message) && DRIVER_MESSAGE.test(message)) {
      return true;
    }
  }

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
