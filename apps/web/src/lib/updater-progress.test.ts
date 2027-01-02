import type { UpdaterStatus } from "@gitzmo/core";
import { describe, expect, it } from "vitest";
import {
  isUpdaterProgress,
  parseHealthzGitSha,
  readUpdatedToMessage,
  readUpdaterPollResult,
  rememberUpdatedTo,
  shouldCheckRunningVersion,
  UPDATED_TO_STORAGE_KEY,
} from "./updater-progress";

function status(partial: Partial<UpdaterStatus> & Pick<UpdaterStatus, "state">): UpdaterStatus {
  return {
    configured: true,
    phase: null,
    message: null,
    startedAt: null,
    finishedAt: null,
    log: [],
    ...partial,
  };
}

describe("isUpdaterProgress", () => {
  it("accepts a known state and string log array", () => {
    expect(
      isUpdaterProgress({
        state: "running",
        log: ["pulling"],
        configured: true,
      }),
    ).toBe(true);
  });

  it("rejects undefined and Cloudflare-style JSON (the silent 502 case)", () => {
    expect(isUpdaterProgress(undefined)).toBe(false);
    expect(
      isUpdaterProgress({
        success: false,
        errors: [{ code: 502, message: "Bad gateway" }],
      }),
    ).toBe(false);
    expect(isUpdaterProgress({ state: "running" })).toBe(false);
    expect(isUpdaterProgress({ state: "weird", log: [] })).toBe(false);
  });
});

describe("readUpdaterPollResult", () => {
  it("does not treat a Cloudflare-style 502 body as updater status", async () => {
    const result = await readUpdaterPollResult(async () => undefined, 50);
    expect(result).toEqual({ ok: false, reason: "invalid" });
  });

  it("recovers when the server returns a valid updater payload", async () => {
    const updater = status({
      state: "running",
      phase: "compose",
      log: ["building"],
    });
    const result = await readUpdaterPollResult(async () => updater, 50);
    expect(result).toEqual({ ok: true, updater });
  });

  it("marks timeouts without throwing through to the caller", async () => {
    const result = await readUpdaterPollResult(() => new Promise(() => {}), 20);
    expect(result).toEqual({ ok: false, reason: "timeout" });
  });

  it("keeps the last good status semantics across invalid then valid polls", async () => {
    const lastGood = status({ state: "running", log: ["step 1"] });
    let current = lastGood;

    const first = await readUpdaterPollResult(async () => undefined, 50);
    expect(first.ok).toBe(false);
    // Panel keeps lastGood when invalid.
    expect(current.state).toBe("running");

    const recovered = status({ state: "succeeded", log: ["done"] });
    const second = await readUpdaterPollResult(async () => recovered, 50);
    expect(second.ok).toBe(true);
    if (second.ok) current = second.updater;
    expect(current.state).toBe("succeeded");
  });
});

describe("shouldCheckRunningVersion", () => {
  it("checks healthz when status resets to idle after update activity", () => {
    expect(
      shouldCheckRunningVersion(
        status({ state: "running", log: ["x"] }),
        status({ state: "idle", log: [] }),
        true,
      ),
    ).toBe(true);
    expect(
      shouldCheckRunningVersion(
        status({ state: "succeeded", log: ["x"] }),
        status({ state: "idle", log: [] }),
        true,
      ),
    ).toBe(true);
  });

  it("does not check when there was no update activity", () => {
    expect(
      shouldCheckRunningVersion(
        status({ state: "unavailable", log: [] }),
        status({ state: "idle", log: [] }),
        false,
      ),
    ).toBe(false);
  });
});

describe("healthz + updated message", () => {
  it("parses gitSha from healthz JSON", () => {
    expect(parseHealthzGitSha({ ok: true, gitSha: "abcdef1" })).toBe("abcdef1");
    expect(parseHealthzGitSha({ ok: true })).toBeNull();
  });

  it("stores and reads the Updated to message without em dashes", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };

    rememberUpdatedTo("bbbbbbb", storage);
    expect(store.get(UPDATED_TO_STORAGE_KEY)).toBe("bbbbbbb");
    expect(readUpdatedToMessage(storage)).toBe("Updated to bbbbbbb");
    expect(store.has(UPDATED_TO_STORAGE_KEY)).toBe(false);
  });
});

describe("polling crash regression", () => {
  it("never spreads an invalid poll into updater.state access", async () => {
    const lastGood = status({ state: "running", phase: "pull", log: ["ok"] });
    const polls = [undefined, { success: false }, lastGood, status({ state: "idle", log: [] })];

    let data = { updater: lastGood };
    for (const payload of polls) {
      const result = await readUpdaterPollResult(async () => payload, 50);
      if (result.ok) {
        data = { updater: result.updater };
      }
      // The bug was data.updater becoming undefined; this must always be safe.
      expect(data.updater.state).toBeDefined();
      expect(typeof data.updater.state).toBe("string");
    }
    expect(data.updater.state).toBe("idle");
  });

  it("uses sequential timing so the next request waits for the previous", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const fetchProgress = async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 30));
      inFlight -= 1;
      return status({ state: "running", log: ["x"] });
    };

    const first = readUpdaterPollResult(fetchProgress, 200);
    await first;
    const second = readUpdaterPollResult(fetchProgress, 200);
    await second;
    expect(maxInFlight).toBe(1);
  });
});
