import { type createDb, isTransientConnectionError } from "@gitzmo/db";
import { describe, expect, it, vi } from "vitest";
import { MAX_CONNECTION_JOB_ATTEMPTS, processJob, runWorkerLoop } from "./index";

function connectionError(message = "Connection terminated unexpectedly", code = "ECONNRESET") {
  return Object.assign(new Error(message), { code });
}

describe("worker db reconnect", () => {
  it("keeps the poll loop running after a dropped connection then recovers", async () => {
    const warns: Array<Record<string, unknown>> = [];
    const logger = {
      info: vi.fn(),
      warn: vi.fn((msg: string, fields?: Record<string, unknown>) => {
        warns.push({ msg, ...fields });
      }),
      error: vi.fn(),
    };

    const sleeps: number[] = [];
    let ticks = 0;
    const claimed: string[] = [];

    const result = await runWorkerLoop({
      db: { $client: {} } as ReturnType<typeof createDb>,
      logger,
      pollMs: 5,
      maxIterations: 5,
      random: () => 0,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      tick: async () => {
        ticks += 1;
        if (ticks === 1) {
          throw connectionError();
        }
        if (ticks === 2) {
          throw Object.assign(new Error("terminating connection due to administrator command"), {
            code: "57P01",
          });
        }
        claimed.push(`tick-${ticks}`);
        return ticks === 3 ? 0 : 1;
      },
    });

    expect(ticks).toBeGreaterThanOrEqual(3);
    expect(claimed.length).toBeGreaterThanOrEqual(1);
    expect(result.consecutiveFailures).toBe(0);
    expect(sleeps[0]).toBe(500);
    expect(sleeps[1]).toBe(1000);
    expect(warns.some((w) => w.msg === "db reconnect" && w.code === "ECONNRESET")).toBe(true);
    expect(warns.some((w) => w.msg === "db reconnect" && w.code === "57P01")).toBe(true);
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe("processJob connection failures", () => {
  it("marks connection-failed jobs retryable via failJob(requeue=true)", async () => {
    const failJobCalls: Array<{ id: string; requeue: boolean; error: string }> = [];
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    await processJob(
      { $client: {} } as ReturnType<typeof createDb>,
      {
        id: "job_1",
        orgId: null,
        name: "review.post",
        payload: "{}",
        attempts: 2,
        lockedBy: "claim_1",
      },
      null,
      null,
      logger,
      {
        runJob: async () => {
          throw connectionError("Connection terminated unexpectedly", "ECONNRESET");
        },
        failJob: async (_db, id, error, requeue) => {
          failJobCalls.push({ id, requeue: Boolean(requeue), error });
        },
        completeJob: async () => {
          throw new Error("complete should not run");
        },
      },
    );

    expect(failJobCalls).toEqual([
      {
        id: "job_1",
        requeue: true,
        error: "Connection terminated unexpectedly",
      },
    ]);
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      "db reconnect",
      expect.objectContaining({ code: "ECONNRESET", jobId: "job_1" }),
    );
    expect(isTransientConnectionError(connectionError())).toBe(true);
  });

  it("stops requeueing connection failures after the connection retry cap", async () => {
    const failJobCalls: Array<{ requeue: boolean }> = [];
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    await processJob(
      { $client: {} } as ReturnType<typeof createDb>,
      {
        id: "job_cap",
        orgId: null,
        name: "review.post",
        payload: "{}",
        attempts: MAX_CONNECTION_JOB_ATTEMPTS,
        lockedBy: "claim_cap",
      },
      null,
      null,
      logger,
      {
        runJob: async () => {
          throw connectionError();
        },
        failJob: async (_db, _id, _error, requeue) => {
          failJobCalls.push({ requeue: Boolean(requeue) });
        },
      },
    );

    expect(failJobCalls).toEqual([{ requeue: false }]);
  });

  it("still permanently fails genuine application errors after enough attempts", async () => {
    const failJobCalls: Array<{ requeue: boolean }> = [];
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    await processJob(
      { $client: {} } as ReturnType<typeof createDb>,
      {
        id: "job_2",
        orgId: null,
        name: "review.post",
        payload: "{}",
        attempts: 5,
      },
      null,
      null,
      logger,
      {
        runJob: async () => {
          throw new Error("logic boom");
        },
        failJob: async (_db, _id, _error, requeue) => {
          failJobCalls.push({ requeue: Boolean(requeue) });
        },
      },
    );

    expect(failJobCalls).toEqual([{ requeue: false }]);
    expect(logger.error).toHaveBeenCalled();
  });

  it("recovers when failJob itself hits a dead connection", async () => {
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    await processJob(
      { $client: {} } as ReturnType<typeof createDb>,
      {
        id: "job_3",
        orgId: null,
        name: "sync.repo",
        payload: "{}",
        attempts: 1,
      },
      null,
      null,
      logger,
      {
        runJob: async () => {
          throw connectionError("server closed the connection unexpectedly", "08006");
        },
        failJob: async () => {
          throw connectionError("cannot acquire a connection", "ECONNREFUSED");
        },
      },
    );

    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      "db reconnect",
      expect.objectContaining({
        code: "ECONNREFUSED",
        note: "failJob deferred; stuck recovery will reclaim",
      }),
    );
  });
});
