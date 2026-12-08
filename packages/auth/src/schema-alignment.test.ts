import { createDb } from "@gitzmo/db";
import { createConsoleEmailSender } from "@gitzmo/email";
import { describe, expect, it } from "vitest";
import { createAuth } from "./server";

function isSchemaMismatch(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  const message = error instanceof Error ? error.message : String(error);
  return name.includes("SchemaMismatch") || /SchemaMismatch|missing columns/i.test(message);
}

/**
 * Better Auth validates the Drizzle schema object on first adapter use.
 * This catches org/teams column drift without requiring a live Postgres.
 */
describe("drizzle schema alignment with Better Auth org plugin", () => {
  it("accepts the shared Drizzle schema (no SchemaMismatchError)", async () => {
    const db = createDb("postgres://gitzmo:gitzmo@127.0.0.1:1/gitzmo", {
      max: 1,
      connect_timeout: 1,
    });
    const auth = createAuth({
      db,
      secret: "test-secret-with-at-least-32-chars!!",
      baseURL: "http://localhost:3000",
      email: createConsoleEmailSender(),
      enableTanstackCookies: false,
      rateLimitStorage: "memory",
      useSecureCookies: false,
    });

    try {
      await auth.api.getSession({ headers: new Headers() });
    } catch (error) {
      expect(isSchemaMismatch(error)).toBe(false);
      if (isSchemaMismatch(error)) {
        throw error;
      }
      // Connection refused / timeout is expected without Postgres — schema already passed.
    }
  });
});
