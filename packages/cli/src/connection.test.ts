import { describe, expect, it } from "vitest";
import { testDatabaseConnection } from "./connection";

describe("testDatabaseConnection", () => {
  it("fails fast on invalid format without opening a socket", async () => {
    const result = await testDatabaseConnection("not-a-url");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("format");
      expect(result.error.toLowerCase()).toMatch(/postgres/);
    }
  });

  it("returns a connection error for an unreachable host without leaking the password", async () => {
    const url = "postgres://gitzmo:super-secret@127.0.0.1:1/gitzmo";
    const result = await testDatabaseConnection(url, { connectTimeoutSeconds: 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("connection");
      expect(result.error.includes("super-secret")).toBe(false);
      expect(result.error.includes(url)).toBe(false);
    }
  });
});
