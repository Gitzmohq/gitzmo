/** Envelope encryption stubs for self-host KEK wrapping. */
export type KeyEncryptionKey = {
  id: string;
  /** 32 raw bytes */
  bytes: Uint8Array;
};

export function decodeKekBase64(value: string): Uint8Array {
  const bytes = Buffer.from(value, "base64");
  if (bytes.byteLength !== 32) {
    throw new Error("GITZMO_KEK must decode to 32 bytes");
  }
  return new Uint8Array(bytes);
}
