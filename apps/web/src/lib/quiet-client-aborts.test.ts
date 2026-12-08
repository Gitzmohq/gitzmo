import { describe, expect, it } from "vitest";
import { installQuietClientAbortLogging, isClientAbortError } from "./quiet-client-aborts";

describe("isClientAbortError", () => {
  it("recognizes Node ECONNRESET abort shapes", () => {
    const err = Object.assign(new Error("aborted"), {
      code: "ECONNRESET",
      cause: Object.assign(new Error("aborted"), { code: "ECONNRESET" }),
    });
    expect(isClientAbortError(err)).toBe(true);
  });

  it("recognizes AbortError", () => {
    expect(isClientAbortError(new DOMException("The operation was aborted.", "AbortError"))).toBe(
      true,
    );
  });

  it("ignores unrelated errors", () => {
    expect(isClientAbortError(new Error("boom"))).toBe(false);
    expect(isClientAbortError({ message: "aborted", code: "EPIPE" })).toBe(false);
  });
});

describe("installQuietClientAbortLogging", () => {
  it("suppresses abort noise and restores console.error", () => {
    const calls: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      calls.push(args);
    };
    const restore = installQuietClientAbortLogging();
    console.error(Object.assign(new Error("aborted"), { code: "ECONNRESET" }));
    expect(calls).toHaveLength(0);
    console.error("real problem");
    expect(calls).toEqual([["real problem"]]);
    restore();
    console.error("after restore");
    expect(calls).toEqual([["real problem"], ["after restore"]]);
    console.error = original;
  });
});
