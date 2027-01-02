import {
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import path from "node:path";
import { assertSafeEnvValue, formatEnvFileValue } from "@gitzmo/config/env-value";

/** Read a KEY=value from .env-style contents (first uncommented match). */
export function readEnvValue(contents: string, key: string): string | undefined {
  for (const line of contents.split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!trimmed.startsWith(`${key}=`)) continue;
    let value = trimmed.slice(key.length + 1);
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).replace(/\\\$/g, "$").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
    return value;
  }
  return undefined;
}

/**
 * Update or append KEY=value lines. Values are quoted safely; control characters are rejected.
 * Never log replacement values.
 */
export function upsertEnvValues(contents: string, replacements: Record<string, string>): string {
  const keys = Object.keys(replacements);
  if (keys.length === 0) return contents;

  for (const key of keys) {
    assertSafeEnvValue(replacements[key] ?? "", key);
  }

  const hadTrailingNewline = contents.length === 0 || contents.endsWith("\n");
  const rawLines = contents.length === 0 ? [] : contents.split("\n");
  const lines =
    rawLines.length > 0 && rawLines[rawLines.length - 1] === "" ? rawLines.slice(0, -1) : rawLines;

  const seen = new Set<string>();
  const next = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return line;
    for (const key of keys) {
      if (!trimmed.startsWith(`${key}=`)) continue;
      seen.add(key);
      return `${key}=${formatEnvFileValue(replacements[key] ?? "", key)}`;
    }
    return line;
  });

  for (const key of keys) {
    if (!seen.has(key)) next.push(`${key}=${formatEnvFileValue(replacements[key] ?? "", key)}`);
  }

  const body = next.join("\n");
  return hadTrailingNewline ? `${body}\n` : body;
}

export function readEnvFile(envPath: string): string {
  if (!existsSync(envPath)) return "";
  return readFileSync(envPath, "utf8");
}

/** Write .env with mode 0600. */
export function writeEnvFile(envPath: string, contents: string) {
  const body = contents.endsWith("\n") ? contents : `${contents}\n`;
  writeFileSync(envPath, body, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(envPath, 0o600);
  } catch {
    // Best-effort on platforms that ignore mode.
  }
}

/**
 * Atomically replace an .env file: temp in the same directory, mode 0600, fsync, rename.
 */
export function writeEnvFileAtomic(envPath: string, contents: string) {
  const body = contents.endsWith("\n") ? contents : `${contents}\n`;
  const dir = path.dirname(envPath);
  const tmpPath = path.join(
    dir,
    `.env.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`,
  );
  let fd: number | undefined;
  try {
    fd = openSync(tmpPath, "wx", 0o600);
    writeSync(fd, body, undefined, "utf8");
    fsyncSync(fd);
    closeSync(fd);
    fd = undefined;
    renameSync(tmpPath, envPath);
    try {
      chmodSync(envPath, 0o600);
    } catch {
      // Best-effort.
    }
  } catch (error) {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        // ignore
      }
    }
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw error;
  }
}

export function envPathForRoot(rootDir: string) {
  return path.join(rootDir, ".env");
}

/** Keys cleared on reset --clear-secrets (never printed). */
export const CLEARABLE_SECRET_KEYS = [
  "DATABASE_URL",
  "POSTGRES_PASSWORD",
  "BETTER_AUTH_SECRET",
  "GITZMO_KEK",
  "GITZMO_UPDATER_TOKEN",
  "GITHUB_CLIENT_SECRET",
  "GITHUB_APP_PRIVATE_KEY",
  "GITHUB_WEBHOOK_SECRET",
  "RESEND_API_KEY",
] as const;

export function clearSecretKeys(contents: string, keys: readonly string[] = CLEARABLE_SECRET_KEYS) {
  const replacements: Record<string, string> = {};
  for (const key of keys) {
    if (readEnvValue(contents, key) !== undefined) {
      replacements[key] = "";
    }
  }
  return upsertEnvValues(contents, replacements);
}
