import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verify X-Hub-Signature-256 over the raw request body.
 * Uses constant-time compare. Never log the body or secret.
 */
export function verifyGithubWebhookSignature(options: {
  rawBody: string | Buffer;
  signatureHeader: string | null | undefined;
  secret: string;
}): boolean {
  const header = options.signatureHeader?.trim();
  if (!header?.startsWith("sha256=")) return false;
  const provided = header.slice("sha256=".length);
  if (!/^[0-9a-f]+$/i.test(provided) || provided.length !== 64) return false;

  const digest = createHmac("sha256", options.secret).update(options.rawBody).digest("hex");
  const a = Buffer.from(digest, "utf8");
  const b = Buffer.from(provided.toLowerCase(), "utf8");
  if (a.byteLength !== b.byteLength) return false;
  return timingSafeEqual(a, b);
}

export function signGithubWebhookBody(rawBody: string | Buffer, secret: string): string {
  const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${digest}`;
}
