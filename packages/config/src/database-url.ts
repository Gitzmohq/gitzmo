/**
 * Helpers for self-host DATABASE_URL and bundled Postgres credentials.
 * Never log or return passwords from these helpers.
 */

export type BundledPostgresEnv = {
  POSTGRES_USER?: string;
  POSTGRES_PASSWORD?: string;
  POSTGRES_DB?: string;
  /** Override for tests; Compose auto-connect always uses the service hostname. */
  POSTGRES_HOST?: string;
  DATABASE_URL?: string;
};

export type BundledDatabaseParts = {
  user: string;
  password: string;
  database: string;
  host?: string;
  port?: number | string;
};

const DEFAULT_USER = "gitzmo";
const DEFAULT_DB = "gitzmo";
const DEFAULT_HOST = "postgres";
const DEFAULT_PORT = "5432";

/** Encode a password for use in a postgres:// URL userinfo segment. */
export function encodeDatabasePassword(password: string): string {
  return encodeURIComponent(password);
}

/** Build postgres://USER:PASSWORD@HOST:PORT/DB with URL-encoded user, password, and database. */
export function buildBundledDatabaseUrl(parts: BundledDatabaseParts): string {
  const user = encodeURIComponent(parts.user.trim() || DEFAULT_USER);
  const database = encodeURIComponent(parts.database.trim() || DEFAULT_DB);
  const host = (parts.host ?? DEFAULT_HOST).trim() || DEFAULT_HOST;
  const port = String(parts.port ?? DEFAULT_PORT).trim() || DEFAULT_PORT;
  if (!parts.password) {
    throw new Error("POSTGRES_PASSWORD is required to build the bundled DATABASE_URL");
  }
  const password = encodeDatabasePassword(parts.password);
  return `postgres://${user}:${password}@${host}:${port}/${database}`;
}

/**
 * When DATABASE_URL is empty and bundled Postgres credentials are present,
 * derive the Compose-network URL. Otherwise return DATABASE_URL as-is (or undefined).
 */
export function resolveDatabaseUrl(env: BundledPostgresEnv): string | undefined {
  const explicit = env.DATABASE_URL?.trim();
  if (explicit) return explicit;

  const password = env.POSTGRES_PASSWORD?.trim();
  if (!password) return undefined;

  return buildBundledDatabaseUrl({
    user: env.POSTGRES_USER?.trim() || DEFAULT_USER,
    password,
    database: env.POSTGRES_DB?.trim() || DEFAULT_DB,
    host: env.POSTGRES_HOST?.trim() || DEFAULT_HOST,
    port: DEFAULT_PORT,
  });
}

/** True when a DATABASE_URL host is the bundled Compose service name. */
export function isBundledPostgresHost(hostname: string | null | undefined): boolean {
  return (hostname || "").trim().toLowerCase() === DEFAULT_HOST;
}

/**
 * Extract the password from a bundled DATABASE_URL (host `postgres`).
 * Used to upgrade old installs that only had DATABASE_URL=postgres://gitzmo:gitzmo@postgres/...
 */
export function extractBundledPostgresPassword(databaseUrl: string): string | undefined {
  try {
    const parsed = new URL(databaseUrl.trim());
    if (!isBundledPostgresHost(parsed.hostname)) return undefined;
    if (!parsed.password) return undefined;
    return decodeURIComponent(parsed.password);
  } catch {
    return undefined;
  }
}

/**
 * When POSTGRES_PASSWORD is missing but DATABASE_URL points at bundled postgres,
 * return the password to write into .env. Otherwise undefined.
 */
export function deriveMissingBundledPostgresPassword(env: BundledPostgresEnv): string | undefined {
  if (env.POSTGRES_PASSWORD?.trim()) return undefined;
  const url = env.DATABASE_URL?.trim();
  if (!url) return undefined;
  return extractBundledPostgresPassword(url);
}

export type MaskedDatabaseUrl = {
  /** Safe display string, e.g. postgres://***@db.example.com:5432/gitzmo */
  masked: string;
  host: string | null;
  database: string | null;
  port: string | null;
  protocol: string | null;
};

/**
 * Mask a database URL for UI/logs: never include the password.
 * Returns host + database (+ port when non-default).
 */
export function maskDatabaseUrl(url: string): MaskedDatabaseUrl {
  const trimmed = url.trim();
  if (!trimmed) {
    return { masked: "", host: null, database: null, port: null, protocol: null };
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.replace(/:$/, "") || "postgres";
    const host = parsed.hostname || null;
    const port = parsed.port || null;
    const database = parsed.pathname.replace(/^\//, "") || null;
    const hostPart = host ? (port && port !== "5432" ? `${host}:${port}` : host) : "unknown-host";
    const dbPart = database ? `/${database}` : "";
    return {
      masked: `${protocol}://***@${hostPart}${dbPart}`,
      host,
      database,
      port,
      protocol,
    };
  } catch {
    return {
      masked: "postgres://***@(unparseable)",
      host: null,
      database: null,
      port: null,
      protocol: null,
    };
  }
}

const DATABASE_URL_PATTERN = /^(postgres|postgresql):\/\//i;

/**
 * Validate that a value looks like a Postgres connection URL.
 * Does not open a connection.
 */
function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function validateDatabaseUrlFormat(
  url: string,
): { ok: true } | { ok: false; error: string } {
  // Reject before trim so trailing CR/LF cannot be silently discarded.
  if (hasControlCharacters(url)) {
    return {
      ok: false,
      error: "Database URL must not contain control characters",
    };
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return { ok: false, error: "Database URL is required" };
  }
  if (!DATABASE_URL_PATTERN.test(trimmed)) {
    return {
      ok: false,
      error: "Database URL must start with postgres:// or postgresql://",
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      return { ok: false, error: "Database URL must include a host" };
    }
    if (!parsed.pathname || parsed.pathname === "/") {
      return { ok: false, error: "Database URL must include a database name" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Database URL is not a valid URL" };
  }
}

/** Generate a strong random password suitable for POSTGRES_PASSWORD (URL-safe). */
export function generatePostgresPassword(bytes = 24): string {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return Buffer.from(buf).toString("base64url");
}

/** Merge a profile into COMPOSE_PROFILES without duplicates. */
export function addComposeProfile(existing: string | undefined, profile: string): string {
  const parts = String(existing || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.includes(profile)) parts.push(profile);
  return parts.join(",");
}

/** Remove a profile from COMPOSE_PROFILES. */
export function removeComposeProfile(existing: string | undefined, profile: string): string {
  return String(existing || "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && part !== profile)
    .join(",");
}
