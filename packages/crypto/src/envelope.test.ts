import { describe, expect, it } from "vitest";
import {
  decodeKekBase64,
  decryptString,
  encryptString,
  parseEncryptedBlob,
  serializeEncryptedBlob,
} from "./index";

describe("envelope encryption", () => {
  it("round-trips a token", () => {
    const bytes = decodeKekBase64(Buffer.alloc(32, 7).toString("base64"));
    const kek = { id: "local-1", bytes };
    const blob = encryptString("ghs_test_token", kek);
    const encoded = serializeEncryptedBlob(blob);
    expect(decryptString(parseEncryptedBlob(encoded), kek)).toBe("ghs_test_token");
  });

  it("round-trips a BYOK AI API key without leaking plaintext in the blob", () => {
    const bytes = decodeKekBase64(Buffer.alloc(32, 9).toString("base64"));
    const kek = { id: "local-1", bytes };
    const apiKey = "sk-test-ai-key-never-log-me";
    const encoded = serializeEncryptedBlob(encryptString(apiKey, kek));
    expect(encoded).not.toContain(apiKey);
    expect(encoded).toContain("kekId");
    expect(decryptString(parseEncryptedBlob(encoded), kek)).toBe(apiKey);
  });

  it("rejects decrypt with a mismatched KEK id", () => {
    const bytes = decodeKekBase64(Buffer.alloc(32, 3).toString("base64"));
    const blob = encryptString("secret", { id: "a", bytes });
    expect(() => decryptString(blob, { id: "b", bytes })).toThrow(/KEK id mismatch/);
  });
});
