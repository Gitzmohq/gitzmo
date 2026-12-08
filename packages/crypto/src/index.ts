import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** Envelope encryption for self-host KEK wrapping (AES-256-GCM). */
export type KeyEncryptionKey = {
  id: string;
  /** 32 raw bytes */
  bytes: Uint8Array;
};

export type EncryptedBlob = {
  kekId: string;
  /** base64 iv */
  iv: string;
  /** base64 ciphertext+tag */
  ciphertext: string;
};

export function decodeKekBase64(value: string): Uint8Array {
  const bytes = Buffer.from(value, "base64");
  if (bytes.byteLength !== 32) {
    throw new Error("GITZMO_KEK must decode to 32 bytes");
  }
  return new Uint8Array(bytes);
}

export function loadKekFromEnv(env: {
  GITZMO_KEK?: string;
  GITZMO_KEK_ID?: string;
}): KeyEncryptionKey | null {
  if (!env.GITZMO_KEK) return null;
  return {
    id: env.GITZMO_KEK_ID ?? "local-1",
    bytes: decodeKekBase64(env.GITZMO_KEK),
  };
}

export function encryptString(plaintext: string, kek: KeyEncryptionKey): EncryptedBlob {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(kek.bytes), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    kekId: kek.id,
    iv: iv.toString("base64"),
    ciphertext: Buffer.concat([encrypted, tag]).toString("base64"),
  };
}

export function decryptString(blob: EncryptedBlob, kek: KeyEncryptionKey): string {
  if (blob.kekId !== kek.id) {
    throw new Error("KEK id mismatch");
  }
  const raw = Buffer.from(blob.ciphertext, "base64");
  if (raw.byteLength < 17) {
    throw new Error("ciphertext too short");
  }
  const data = raw.subarray(0, raw.byteLength - 16);
  const tag = raw.subarray(raw.byteLength - 16);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(kek.bytes),
    Buffer.from(blob.iv, "base64"),
  );
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** Serialize for a single DB text column. */
export function serializeEncryptedBlob(blob: EncryptedBlob): string {
  return JSON.stringify(blob);
}

export function parseEncryptedBlob(value: string): EncryptedBlob {
  const parsed = JSON.parse(value) as EncryptedBlob;
  if (!parsed?.kekId || !parsed.iv || !parsed.ciphertext) {
    throw new Error("Invalid encrypted blob");
  }
  return parsed;
}
