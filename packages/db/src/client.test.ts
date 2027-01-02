import { describe, expect, it, vi } from "vitest";
import { createDb, emitDbPoolError, onDbPoolEvent } from "./client";

describe("createDb pool events", () => {
  it("keeps pool error listeners attached so emits are handled", () => {
    const onPoolError = vi.fn();
    const db = createDb("postgres://gitzmo:gitzmo@127.0.0.1:1/gitzmo", {
      max: 1,
      connect_timeout: 1,
      disableReadRetry: true,
      onPoolError,
    });

    const seen: Error[] = [];
    const stop = onDbPoolEvent(db, "error", (error) => {
      seen.push(error);
    });

    const err = Object.assign(new Error("Connection terminated unexpectedly"), {
      code: "ECONNRESET",
    });
    emitDbPoolError(db, err);

    expect(onPoolError).toHaveBeenCalledWith(err);
    expect(seen).toEqual([err]);
    stop();
  });
});
