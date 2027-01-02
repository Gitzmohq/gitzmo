import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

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
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

/** Update or append KEY=value lines. Values are written raw (never log them). */
export function upsertEnvValues(contents: string, replacements: Record<string, string>): string {
  const keys = Object.keys(replacements);
  if (keys.length === 0) return contents;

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
      return `${key}=${replacements[key]}`;
    }
    return line;
  });

  for (const key of keys) {
    if (!seen.has(key)) next.push(`${key}=${replacements[key]}`);
  }

  const body = next.join("\n");
  return hadTrailingNewline ? `${body}\n` : body;
}

export function readEnvFile(envPath: string): string {
  if (!existsSync(envPath)) return "";
  return readFileSync(envPath, "utf8");
}

export function writeEnvFile(envPath: string, contents: string) {
  writeFileSync(envPath, contents.endsWith("\n") ? contents : `${contents}\n`, "utf8");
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
