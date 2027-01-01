import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const GITHUB_CONNECT_COOKIE = "gitzmo_gh_connect";

export type GithubConnectCookiePayload = {
  userId: string;
  state: string;
  installationId?: string;
  setupAction?: string;
  accessToken?: string;
  exp: number;
};

function keyFromSecret(secret: string) {
  return createHash("sha256").update(secret).digest();
}

export function sealGithubConnectCookie(payload: GithubConnectCookiePayload, secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFromSecret(secret), iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function unsealGithubConnectCookie(
  value: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): GithubConnectCookiePayload | null {
  try {
    const buf = Buffer.from(value, "base64url");
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const encrypted = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", keyFromSecret(secret), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
      "utf8",
    );
    const payload = JSON.parse(plaintext) as GithubConnectCookiePayload;
    if (!payload.userId || !payload.state || !payload.exp) return null;
    if (payload.exp < nowSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readCookieValue(cookieHeader: string | null, name: string) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(`${name}=`)) continue;
    return decodeURIComponent(trimmed.slice(name.length + 1));
  }
  return null;
}

export function serializeGithubConnectCookie(options: {
  value: string;
  maxAgeSeconds: number;
  secure: boolean;
}) {
  const parts = [
    `${GITHUB_CONNECT_COOKIE}=${encodeURIComponent(options.value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${options.maxAgeSeconds}`,
  ];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearGithubConnectCookie(secure: boolean) {
  return serializeGithubConnectCookie({ value: "", maxAgeSeconds: 0, secure });
}
