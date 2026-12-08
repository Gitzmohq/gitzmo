import { randomBytes } from "node:crypto";

/** Preferable to crypto.randomUUID when we want opaque prefixed ids. */
export function createId(prefix: string) {
  const id = randomBytes(12).toString("hex");
  return `${prefix}_${id}`;
}
