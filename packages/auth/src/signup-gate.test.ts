import { describe, expect, it } from "vitest";
import { normalizeEmail, SIGNUP_CLOSED_MESSAGE } from "./signup-gate";

describe("signup gate helpers", () => {
  it("normalizes emails for invite matching", () => {
    expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com");
  });

  it("exposes a clear invite-only message without em dashes", () => {
    expect(SIGNUP_CLOSED_MESSAGE.includes("—")).toBe(false);
    expect(SIGNUP_CLOSED_MESSAGE.toLowerCase()).toContain("invite-only");
  });
});
