/** Preferable to crypto.randomUUID when we want opaque prefixed ids. */
export function createId(prefix: string) {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${id}`;
}
