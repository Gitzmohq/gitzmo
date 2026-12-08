import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type InstallStatePayload = {
  orgId: string;
  userId: string;
  nonce: string;
  exp: number;
};

const SEP = ".";

function b64url(input: string | Buffer) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromB64url(input: string) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64").toString("utf8");
}

export function createInstallState(
  payload: Omit<InstallStatePayload, "nonce" | "exp"> & { ttlSeconds?: number },
  secret: string,
): { state: string; nonce: string; expiresAt: Date } {
  const nonce = randomBytes(16).toString("hex");
  const ttlSeconds = payload.ttlSeconds ?? 60 * 15;
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body: InstallStatePayload = {
    orgId: payload.orgId,
    userId: payload.userId,
    nonce,
    exp,
  };
  const encoded = b64url(JSON.stringify(body));
  const sig = createHmac("sha256", secret).update(encoded).digest();
  return {
    state: `${encoded}${SEP}${b64url(sig)}`,
    nonce,
    expiresAt: new Date(exp * 1000),
  };
}

export function verifyInstallState(
  state: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): InstallStatePayload | null {
  const parts = state.split(SEP);
  if (parts.length !== 2) return null;
  const [encoded, sigPart] = parts;
  if (!encoded || !sigPart) return null;

  const expected = createHmac("sha256", secret).update(encoded).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(
      sigPart.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (sigPart.length % 4)) % 4),
      "base64",
    );
  } catch {
    return null;
  }
  if (expected.byteLength !== provided.byteLength || !timingSafeEqual(expected, provided)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromB64url(encoded)) as InstallStatePayload;
    if (!payload.orgId || !payload.userId || !payload.nonce || !payload.exp) return null;
    if (payload.exp < nowSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}

export function githubAppInstallUrl(options: { appSlug: string; state: string }) {
  const url = new URL(`https://github.com/apps/${options.appSlug}/installations/new`);
  url.searchParams.set("state", options.state);
  return url.toString();
}
