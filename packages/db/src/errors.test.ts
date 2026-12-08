import { describe, expect, it, vi } from "vitest";
import { isIdempotentReadSql, isTransientConnectionError, withConnectionRetry } from "./errors";

describe("isTransientConnectionError", () => {
  it("detects ECONNRESET and nested drizzle causes", () => {
    expect(
      isTransientConnectionError(
        Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" }),
      ),
    ).toBe(true);
    expect(
      isTransientConnectionError({
        message: "Failed query: select 1\nparams: x",
        cause: Object.assign(new Error("connection terminated unexpectedly"), {
          code: "ECONNRESET",
        }),
      }),
    ).toBe(true);
    expect(
      isTransientConnectionError(Object.assign(new Error("admin shutdown"), { code: "57P01" })),
    ).toBe(true);
    expect(isTransientConnectionError(new Error("unique violation"))).toBe(false);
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
