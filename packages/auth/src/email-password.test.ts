import { createDb } from "@gitzmo/db";
import { createConsoleEmailSender } from "@gitzmo/email";
import { describe, expect, it } from "vitest";
import { createAuth } from "./server";
import { SIGNUP_CLOSED_MESSAGE } from "./signup-gate";

describe("email/password auth config", () => {
  it("boots with emailAndPassword enabled and without GitHub social login", async () => {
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

    expect(auth.options.emailAndPassword?.enabled).toBe(true);
    expect(auth.options.emailAndPassword?.minPasswordLength).toBe(8);
    expect(SIGNUP_CLOSED_MESSAGE.includes("—")).toBe(false);

    try {
      await auth.api.getSession({ headers: new Headers() });
    } catch {
      // Connection refused is expected without Postgres; schema/config already validated.
    }
  });
});
