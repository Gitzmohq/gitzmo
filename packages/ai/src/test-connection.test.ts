import { describe, expect, it } from "vitest";
import { sanitizeAiError } from "./test-connection";

describe("sanitizeAiError", () => {
  it("redacts OpenAI-style keys", () => {
    expect(sanitizeAiError(new Error("Invalid key sk-abcdefghijklmnopqrstuvwxyz"))).toContain(
      "[redacted]",
    );
    expect(sanitizeAiError(new Error("Invalid key sk-abcdefghijklmnopqrstuvwxyz"))).not.toContain(
      "sk-abcdefgh",
    );
  });

  it("redacts Authorization bearer tokens", () => {
    const message = sanitizeAiError("Authorization: Bearer secret-token-value failed");
    expect(message).toContain("[redacted]");
    expect(message).not.toContain("secret-token-value");
  });

  it("truncates long messages", () => {
    const message = sanitizeAiError("x".repeat(2000));
    expect(message.length).toBeLessThanOrEqual(500);
  });
});
