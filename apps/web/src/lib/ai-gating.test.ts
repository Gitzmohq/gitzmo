import { describe, expect, it } from "vitest";
import { assertCanEnableReviews } from "./ai-gating";

describe("assertCanEnableReviews", () => {
  it("allows disabling without a verified key", () => {
    expect(() => assertCanEnableReviews({ enabled: false, aiKeyVerified: false })).not.toThrow();
  });

  it("allows enabling when the key is verified", () => {
    expect(() => assertCanEnableReviews({ enabled: true, aiKeyVerified: true })).not.toThrow();
  });

  it("rejects enabling without a verified key", () => {
    expect(() => assertCanEnableReviews({ enabled: true, aiKeyVerified: false })).toThrow(
      /Add and test an AI key/,
    );
  });
});
