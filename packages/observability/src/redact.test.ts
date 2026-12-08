import { describe, expect, it, vi } from "vitest";
import { createConsoleLogger } from "./index";
import {
  createRedactingAuthLogHandler,
  redactSensitiveString,
  sanitizeErrorForLog,
} from "./redact";

describe("sanitizeErrorForLog", () => {
  it("redacts DrizzleQueryError params that contain session tokens", () => {
    const drizzleLike = {
      name: "DrizzleQueryError",
      message:
        'Failed query: select "id" from "session" where "token" = $1\nparams: secret-session-token-value',
      query: 'select "id" from "session" where "token" = $1',
      params: ["secret-session-token-value"],
      cause: Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }),
    };

    const safe = sanitizeErrorForLog(drizzleLike);
    const serialized = JSON.stringify(safe);

    expect(serialized).not.toContain("secret-session-token-value");
    expect(safe.params).toBe("[REDACTED]");
    expect(String(safe.message)).toContain("params: [REDACTED]");
    expect(safe.query).toContain("session");
    expect(safe.cause).toMatchObject({ message: expect.stringContaining("ECONNRESET") });
  });

  it("redacts cookie and authorization fragments in free-form strings", () => {
    expect(redactSensitiveString("authorization: Bearer abc.def cookie: session=xyz")).toBe(
      "authorization: [REDACTED] cookie: [REDACTED]",
    );
  });
});

describe("createConsoleLogger", () => {
  it("never prints raw drizzle params when logging errors", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = createConsoleLogger("test");
    log.error("Failed to get session", {
      error: {
        name: "DrizzleQueryError",
        message: "Failed query: select 1\nparams: tok_live_abc",
        query: "select 1",
        params: ["tok_live_abc"],
      },
      token: "should-not-appear",
    });

    const printed = String(spy.mock.calls[0]?.[0] ?? "");
    expect(printed).not.toContain("tok_live_abc");
    expect(printed).not.toContain("should-not-appear");
    expect(printed).toContain("[REDACTED]");
    spy.mockRestore();
  });
});

describe("createRedactingAuthLogHandler", () => {
  it("redacts Better Auth logger args", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = createRedactingAuthLogHandler("auth");
    log("error", "adapter error", {
      params: ["session-token-xyz"],
      cookie: "better-auth.session_token=session-token-xyz",
    });
    const printed = String(spy.mock.calls[0]?.[0] ?? "");
    expect(printed).not.toContain("session-token-xyz");
    expect(printed).toContain("[REDACTED]");
    spy.mockRestore();
  });
});
