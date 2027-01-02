import { generatePostgresPassword } from "@gitzmo/config/database-url";

/** Generate a Better Auth secret (>=32 chars). */
export function generateAuthSecret(): string {
  return generatePostgresPassword(32);
}

/** Generate a 32-byte base64 KEK. */
export function generateKek(): string {
  const buf = new Uint8Array(32);
  globalThis.crypto.getRandomValues(buf);
  return Buffer.from(buf).toString("base64");
}
