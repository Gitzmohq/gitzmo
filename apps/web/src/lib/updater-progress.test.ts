import type { UpdaterStatus } from "@gitzmo/core";
import { describe, expect, it } from "vitest";
import {
  applyUpdaterPoll,
  applyVersionWatchTimeout,
  backoffDelayMs,
  consumeReloadIfReady,
  createUpdatePollSession,
  isUpdaterProgress,
  isVersionWatchTimedOut,
  nextPollDelayMs,
  parseHealthzGitSha,
  readUpdatedToMessage,
  readUpdaterPollResult,
  rememberUpdatedTo,
  shouldReloadForLiveVersion,
  UPDATED_TO_STORAGE_KEY,
  UPDATER_POLL_INTERVAL_MS,
  VERSION_WATCH_TIMEOUT_MESSAGE,
  VERSION_WATCH_TIMEOUT_MS,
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

function memoryStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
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
    expect(current.state).toBe("running");

    const recovered = status({ state: "succeeded", log: ["done"] });
    const second = await readUpdaterPollResult(async () => recovered, 50);
    expect(second.ok).toBe(true);
    if (second.ok) current = second.updater;
    expect(current.state).toBe("succeeded");
  });
});

describe("succeeded reload watch", () => {
  it("starts watching the running version when the updater reports succeeded", () => {
    const session = applyUpdaterPoll(
      createUpdatePollSession(status({ state: "running", log: ["build"] }), 1_000),
      { ok: true, updater: status({ state: "succeeded", log: ["done"] }) },
      2_000,
    );

    expect(session.stopped).toBe(false);
    expect(session.watchingVersion).toBe(true);
    expect(session.lastGood.state).toBe("succeeded");
    expect(session.statusMessage).toContain("reload when the new version is live");
  });

  it("does not reload while healthz still reports the previous commit", () => {
    expect(
      shouldReloadForLiveVersion({
        liveSha: "aaaaaaa",
        baselineSha: "aaaaaaa",
        targetSha: "bbbbbbb",
      }),
    ).toBe(false);
    expect(
      consumeReloadIfReady({
        liveSha: "aaaaaaa",
        baselineSha: "aaaaaaa",
        targetSha: "bbbbbbb",
        storage: memoryStorage(),
      }),
    ).toBeNull();
  });

  it("reloads once the live SHA matches the target version", () => {
    const storage = memoryStorage();
    expect(
      consumeReloadIfReady({
        liveSha: "bbbbbbb",
        baselineSha: "aaaaaaa",
        targetSha: "bbbbbbb",
        storage,
      }),
    ).toBe("bbbbbbb");
    expect(readUpdatedToMessage(storage)).toBe("Updated to bbbbbbb");
  });

  it("does not reload a second time for the same target version", () => {
    const storage = memoryStorage();
    expect(
      consumeReloadIfReady({
        liveSha: "bbbbbbb",
        baselineSha: "aaaaaaa",
        targetSha: "bbbbbbb",
        storage,
      }),
    ).toBe("bbbbbbb");
    expect(
      consumeReloadIfReady({
        liveSha: "bbbbbbb",
        baselineSha: "aaaaaaa",
        targetSha: "bbbbbbb",
        storage,
      }),
    ).toBeNull();
  });
});

describe("unavailable during an in-progress update", () => {
  it("keeps the last good running status and continues watching", () => {
    const running = status({
      state: "running",
      phase: "compose",
      log: ["Restarting containers"],
    });
    const session = applyUpdaterPoll(
      createUpdatePollSession(running, 1_000),
      { ok: true, updater: status({ state: "unavailable", message: "Updater unreachable" }) },
      2_000,
    );

    expect(session.stopped).toBe(false);
    expect(session.reconnecting).toBe(true);
    expect(session.watchingVersion).toBe(true);
    expect(session.lastGood).toEqual(running);
    expect(nextPollDelayMs(session)).toBeGreaterThan(UPDATER_POLL_INTERVAL_MS);
  });

  it("backs off after repeated unavailable polls and times out with a reload prompt", () => {
    let session = createUpdatePollSession(status({ state: "running", log: ["x"] }), 0);
    for (let i = 0; i < 4; i += 1) {
      session = applyUpdaterPoll(
        session,
        { ok: true, updater: status({ state: "unavailable" }) },
        1_000 + i,
      );
    }
    expect(session.consecutiveFailures).toBe(4);
    expect(backoffDelayMs(session.consecutiveFailures)).toBe(16_000);
    expect(isVersionWatchTimedOut(session, VERSION_WATCH_TIMEOUT_MS + 1_000)).toBe(true);

    const timedOut = applyVersionWatchTimeout(session);
    expect(timedOut.stopped).toBe(true);
    expect(timedOut.timedOut).toBe(true);
    expect(timedOut.statusMessage).toBe(VERSION_WATCH_TIMEOUT_MESSAGE);
    expect(timedOut.statusMessage?.includes("\u2014")).toBe(false);
  });

  it("still stops when unavailable happens with no update activity", () => {
    const session = applyUpdaterPoll(
      createUpdatePollSession(status({ state: "idle" }), 1_000),
      { ok: true, updater: status({ state: "unavailable" }) },
      2_000,
    );
    expect(session.stopped).toBe(true);
    expect(session.lastGood.state).toBe("unavailable");
  });
});

describe("healthz + updated message", () => {
  it("parses gitSha from healthz JSON", () => {
    expect(parseHealthzGitSha({ ok: true, gitSha: "abcdef1" })).toBe("abcdef1");
    expect(parseHealthzGitSha({ ok: true })).toBeNull();
  });

  it("stores and reads the Updated to message without em dashes", () => {
    const storage = memoryStorage();
    rememberUpdatedTo("bbbbbbb", storage);
    expect(storage.store.get(UPDATED_TO_STORAGE_KEY)).toBe("bbbbbbb");
    expect(readUpdatedToMessage(storage)).toBe("Updated to bbbbbbb");
    expect(storage.store.has(UPDATED_TO_STORAGE_KEY)).toBe(false);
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
