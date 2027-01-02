/**
 * Safe .env value encoding for Compose and dotenv writers.
 * Never log secrets that pass through these helpers.
 */

export function envValueHasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** Reject CR, LF, NUL, and other control characters in env values. */
export function assertSafeEnvValue(value: string, key?: string): void {
  if (envValueHasControlCharacters(value)) {
    const label = key ? ` for ${key}` : "";
    throw new Error(`Env value${label} contains control characters`);
  }
}

/**
 * Quote a value for .env so Compose/dotenv parse it as a single value.
 * Escapes backslashes, double quotes, and `$` (Compose interpolation).
 */
export function formatEnvFileValue(value: string, key?: string): string {
  assertSafeEnvValue(value, key);
  const escaped = value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\$/g, "\\$");
  return `"${escaped}"`;
}
