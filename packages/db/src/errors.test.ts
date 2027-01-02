import { describe, expect, it, vi } from "vitest";
import {
  connectionErrorCode,
  isIdempotentReadSql,
  isTransientConnectionError,
  reconnectBackoffMs,
  registerDatabaseHost,
  withConnectionRetry,
} from "./errors";

function postgresError(message: string, code: string, severity = "ERROR") {
  return Object.assign(new Error(message), {
    name: "PostgresError",
    code,
    severity,
  });
}

describe("isTransientConnectionError", () => {
  it("detects ECONNRESET, EPIPE, and nested drizzle causes", () => {
    expect(
      isTransientConnectionError(
        Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }),
      ),
    ).toBe(true);
    expect(
      isTransientConnectionError(Object.assign(new Error("write EPIPE"), { code: "EPIPE" })),
    ).toBe(true);
    expect(
      isTransientConnectionError({
        message: "Failed query: select 1\nparams: x",
        cause: Object.assign(new Error("connection terminated unexpectedly"), {
          code: "ECONNRESET",
        }),
      }),
    ).toBe(true);
    expect(isTransientConnectionError(postgresError("admin shutdown", "57P01", "FATAL"))).toBe(
      true,
    );
    expect(isTransientConnectionError(new Error("unique violation"))).toBe(false);
  });

  it("detects 08xxx SQLSTATEs and administrator command text", () => {
    expect(isTransientConnectionError(postgresError("connection_failure", "08006"))).toBe(true);
    expect(isTransientConnectionError(postgresError("protocol violation", "08P01"))).toBe(true);
    expect(
      isTransientConnectionError(new Error("terminating connection due to administrator command")),
    ).toBe(true);
    expect(
      isTransientConnectionError(
        Object.assign(new Error("Connection terminated unexpectedly"), {
          code: "CONNECTION_CLOSED",
        }),
      ),
    ).toBe(true);
  });

  it("does not treat PostgresError 23505 as a connection error when params contain 080bc", () => {
    expect(
      isTransientConnectionError({
        message: 'Failed query: insert into "session" ("id") values ($1)\nparams: 080bc',
        cause: postgresError("duplicate key value violates unique constraint", "23505"),
      }),
    ).toBe(false);
    expect(
      isTransientConnectionError(
        postgresError("duplicate key value violates unique constraint", "23505"),
      ),
    ).toBe(false);
  });

  it("does not treat Node errno names like EPIPE as SQLSTATEs", () => {
    expect(connectionErrorCode(Object.assign(new Error("write EPIPE"), { code: "EPIPE" }))).toBe(
      "EPIPE",
    );
    expect(
      isTransientConnectionError(Object.assign(new Error("write EPIPE"), { code: "EPIPE" })),
    ).toBe(true);
    expect(
      isTransientConnectionError(
        Object.assign(new Error("operation not permitted"), { code: "EPERM" }),
      ),
    ).toBe(false);
  });

  it("does not treat GitHub DNS failures as DB connection errors", () => {
    registerDatabaseHost("ep-example.neon.tech");
    expect(
      isTransientConnectionError(
        Object.assign(new Error("getaddrinfo ENOTFOUND api.github.com"), {
          code: "ENOTFOUND",
          hostname: "api.github.com",
          syscall: "getaddrinfo",
        }),
      ),
    ).toBe(false);
    expect(
      isTransientConnectionError(
        Object.assign(new Error("getaddrinfo EAI_AGAIN api.github.com"), {
          code: "EAI_AGAIN",
          hostname: "api.github.com",
        }),
      ),
    ).toBe(false);
  });

  it("treats DNS failures against the registered DB host as connection errors", () => {
    registerDatabaseHost("ep-example.neon.tech");
    expect(
      isTransientConnectionError(
        Object.assign(new Error("getaddrinfo ENOTFOUND ep-example.neon.tech"), {
          code: "ENOTFOUND",
          hostname: "ep-example.neon.tech",
        }),
      ),
    ).toBe(true);
  });
});

describe("connectionErrorCode", () => {
  it("reads nested codes", () => {
    expect(
      connectionErrorCode({
        message: "Failed query",
        cause: Object.assign(new Error("reset"), { code: "ECONNRESET" }),
      }),
    ).toBe("ECONNRESET");
    expect(connectionErrorCode(new Error("no code"))).toBeUndefined();
  });
});

describe("reconnectBackoffMs", () => {
  it("caps exponential growth and adds jitter", () => {
    expect(reconnectBackoffMs(1, { random: () => 0 })).toBe(500);
    expect(reconnectBackoffMs(2, { random: () => 0 })).toBe(1000);
    expect(reconnectBackoffMs(10, { random: () => 0 })).toBe(30_000);
    expect(reconnectBackoffMs(3, { random: () => 0.5, jitterMs: 200 })).toBe(2000 + 100);
  });
});

describe("isIdempotentReadSql", () => {
  it("allows selects and rejects writes", () => {
    expect(isIdempotentReadSql('select "id" from "session" where "token" = $1')).toBe(true);
    expect(isIdempotentReadSql("WITH x AS (SELECT 1) SELECT * FROM x")).toBe(true);
    expect(isIdempotentReadSql('insert into "session" ("id") values ($1)')).toBe(false);
    expect(isIdempotentReadSql('update "session" set "updated_at" = $1')).toBe(false);
  });
});

describe("withConnectionRetry", () => {
  it("retries once on transient connection errors", async () => {
    const op = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }))
      .mockResolvedValueOnce("ok");
    await expect(withConnectionRetry(op)).resolves.toBe("ok");
    expect(op).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-transient errors", async () => {
    const op = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(withConnectionRetry(op)).rejects.toThrow("boom");
    expect(op).toHaveBeenCalledTimes(1);
  });
});
