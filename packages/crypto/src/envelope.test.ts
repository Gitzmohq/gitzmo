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
});
