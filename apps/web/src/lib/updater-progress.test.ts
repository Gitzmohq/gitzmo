import type { UpdaterStatus } from "@gitzmo/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyUpdaterPoll,
  applyVersionWatchTimeout,
  backoffDelayMs,
  clearReloadedFor,
  clearStartingSha,
  clearStartingShaIfUpdateEnded,
  consumeReloadIfReady,
  createUpdatePollSession,
  fetchRunningGitSha,
  HEALTHZ_TIMEOUT_MS,
  hasReloadedFor,
  isUpdaterProgress,
  isVersionWatchTimedOut,
  nextPollDelayMs,
  parseHealthzGitSha,
  readStartingSha,
  readUpdatedToMessage,
  rememberStartingSha,
  rememberUpdatedTo,
  resetMemoryStorageForTests,
  resolveInitialUpdateUi,
  STARTING_SHA_STORAGE_KEY,
  shouldReloadForLiveVersion,
  storageGet,
  storageSet,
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

function throwingStorage() {
  return {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
    removeItem: () => {
      throw new Error("blocked");
    },
  };
}

afterEach(() => {
  resetMemoryStorageForTests();
});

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

describe("reload against starting SHA", () => {
  it("reloads when live SHA differs from the SHA recorded at update start", () => {
    expect(
      shouldReloadForLiveVersion({
        liveSha: "ccccccc",
        startingSha: "aaaaaaa",
      }),
    ).toBe(true);
    // Stale cached latestShaShort must not gate the reload.
    expect(
      shouldReloadForLiveVersion({
        liveSha: "ccccccc",
        startingSha: "aaaaaaa",
      }),
    ).toBe(true);
  });

  it("does not reload while healthz still reports the starting commit", () => {
    expect(
      shouldReloadForLiveVersion({
        liveSha: "aaaaaaa",
        startingSha: "aaaaaaa",
      }),
    ).toBe(false);
  });

  it("keys the one-shot reload guard to the new live SHA", () => {
    const storage = memoryStorage();
    expect(
      consumeReloadIfReady({
        liveSha: "ccccccc",
        startingSha: "aaaaaaa",
        storage,
      }),
    ).toBe("ccccccc");
    expect(hasReloadedFor("ccccccc", storage)).toBe(true);
    expect(
      consumeReloadIfReady({
        liveSha: "ccccccc",
        startingSha: "aaaaaaa",
        storage,
      }),
    ).toBeNull();
  });
});

describe("post-reload finished detection", () => {
  it("treats the update as finished when live SHA already moved past the starting SHA", () => {
    const storage = memoryStorage({
      [STARTING_SHA_STORAGE_KEY]: "aaaaaaa",
      [UPDATED_TO_STORAGE_KEY]: "bbbbbbb",
    });
    const result = resolveInitialUpdateUi({
      pageSha: "bbbbbbb",
      updater: status({ state: "succeeded", log: ["done"] }),
      liveSha: "bbbbbbb",
      storage,
    });
    expect(result.shouldPoll).toBe(false);
    expect(result.message).toBe("Updated to bbbbbbb");
    expect(readStartingSha(storage)).toBeNull();
  });

  it("consumes the one-time Updated to marker on the first post-reload render", () => {
    const storage = memoryStorage({
      [STARTING_SHA_STORAGE_KEY]: "aaaaaaa",
    });
    markViaConsume(storage, "bbbbbbb");
    const first = resolveInitialUpdateUi({
      pageSha: "bbbbbbb",
      updater: status({ state: "succeeded", log: ["done"] }),
      liveSha: "bbbbbbb",
      storage,
    });
    expect(first.shouldPoll).toBe(false);
    expect(first.message).toBe("Updated to bbbbbbb");
    expect(storage.store.has(UPDATED_TO_STORAGE_KEY)).toBe(false);
    expect(readStartingSha(storage)).toBeNull();
  });

  it("shows a normal idle state on a second visit after a successful update", () => {
    const storage = memoryStorage({
      [STARTING_SHA_STORAGE_KEY]: "aaaaaaa",
    });
    markViaConsume(storage, "bbbbbbb");
    resolveInitialUpdateUi({
      pageSha: "bbbbbbb",
      updater: status({ state: "succeeded", log: ["done"] }),
      liveSha: "bbbbbbb",
      storage,
    });

    // reloadedFor remains as a loop guard, but must not keep showing success forever.
    expect(hasReloadedFor("bbbbbbb", storage)).toBe(true);
    const second = resolveInitialUpdateUi({
      pageSha: "bbbbbbb",
      updater: status({ state: "idle", log: [] }),
      liveSha: "bbbbbbb",
      storage,
    });
    expect(second.shouldPoll).toBe(false);
    expect(second.message).toBeNull();
  });

  it("still polls when an update is started elsewhere after a reload", () => {
    const storage = memoryStorage({
      [STARTING_SHA_STORAGE_KEY]: "aaaaaaa",
    });
    markViaConsume(storage, "bbbbbbb");
    resolveInitialUpdateUi({
      pageSha: "bbbbbbb",
      updater: status({ state: "idle", log: [] }),
      liveSha: "bbbbbbb",
      storage,
    });

    const elsewhere = resolveInitialUpdateUi({
      pageSha: "bbbbbbb",
      updater: status({ state: "running", phase: "compose", log: ["building"] }),
      liveSha: "bbbbbbb",
      storage,
    });
    expect(hasReloadedFor("bbbbbbb", storage)).toBe(true);
    expect(elsewhere.shouldPoll).toBe(true);
    expect(elsewhere.message).toBeNull();
  });
});

function markViaConsume(storage: ReturnType<typeof memoryStorage>, liveSha: string) {
  consumeReloadIfReady({
    liveSha,
    startingSha: "aaaaaaa",
    storage,
  });
}

describe("unavailable during an in-progress update", () => {
  it("counts an unavailable start response as update activity", () => {
    const session = createUpdatePollSession(
      status({ state: "unavailable", message: "Updater unreachable" }),
      1_000,
      { forceActivity: true },
    );
    expect(session.sawActivity).toBe(true);
    expect(session.reconnecting).toBe(true);
    expect(session.watchingVersion).toBe(true);
    expect(session.stopped).toBe(false);
  });

  it("keeps polling when the first poll returns unavailable after start", () => {
    const session = applyUpdaterPoll(
      createUpdatePollSession(status({ state: "idle" }), 1_000, { forceActivity: true }),
      { ok: true, updater: status({ state: "unavailable" }) },
      2_000,
    );
    expect(session.stopped).toBe(false);
    expect(session.sawActivity).toBe(true);
    expect(session.reconnecting).toBe(true);
    expect(session.watchingVersion).toBe(true);
  });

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
});

describe("healthz timeout", () => {
  it("aborts a hung healthz request around 5 seconds", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        });
      });

      const pending = fetchRunningGitSha(fetchImpl as unknown as typeof fetch, HEALTHZ_TIMEOUT_MS);
      await vi.advanceTimersByTimeAsync(HEALTHZ_TIMEOUT_MS);
      await expect(pending).resolves.toBeNull();
      expect(fetchImpl).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("sessionStorage fallback", () => {
  it("falls back to in-memory state when storage throws", () => {
    const blocked = throwingStorage();
    rememberStartingSha("aaaaaaa", blocked);
    expect(readStartingSha(blocked)).toBe("aaaaaaa");
    rememberUpdatedTo("bbbbbbb", blocked);
    expect(readUpdatedToMessage(blocked)).toBe("Updated to bbbbbbb");

    expect(
      consumeReloadIfReady({
        liveSha: "bbbbbbb",
        startingSha: "aaaaaaa",
        storage: blocked,
      }),
    ).toBe("bbbbbbb");
    expect(
      consumeReloadIfReady({
        liveSha: "bbbbbbb",
        startingSha: "aaaaaaa",
        storage: blocked,
      }),
    ).toBeNull();
  });

  it("storage helpers keep memory and durable storage in sync when available", () => {
    const storage = memoryStorage();
    storageSet("k", "v", storage);
    expect(storageGet("k", storage)).toBe("v");
    clearStartingSha(storage);
    clearReloadedFor(storage);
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
});

describe("clear starting SHA when update ends without a new version", () => {
  it("clears the starting SHA marker when the updater reports failed", () => {
    const storage = memoryStorage();
    rememberStartingSha("aaaaaaa", storage);

    const failed = applyUpdaterPoll(
      createUpdatePollSession(status({ state: "running", log: ["build"] }), 1_000, {
        forceActivity: true,
      }),
      { ok: true, updater: status({ state: "failed", message: "Compose failed", log: ["error"] }) },
      2_000,
    );

    expect(failed.failedMessage).toBe("Compose failed");
    clearStartingShaIfUpdateEnded(failed, storage);
    expect(readStartingSha(storage)).toBeNull();

    const revisit = resolveInitialUpdateUi({
      pageSha: "aaaaaaa",
      updater: status({ state: "failed", message: "Compose failed", log: ["error"] }),
      liveSha: "aaaaaaa",
      storage,
    });
    expect(revisit.shouldPoll).toBe(false);
  });

  it("clears the starting SHA marker when the version watch times out", () => {
    const storage = memoryStorage();
    rememberStartingSha("aaaaaaa", storage);
    const watching = createUpdatePollSession(status({ state: "succeeded", log: ["done"] }), 0);
    const timedOut = applyVersionWatchTimeout(watching);
    clearStartingShaIfUpdateEnded(timedOut, storage);
    expect(readStartingSha(storage)).toBeNull();
  });
});

describe("polling crash regression", () => {
  it("never spreads an invalid poll into updater.state access", async () => {
    const lastGood = status({ state: "running", phase: "pull", log: ["ok"] });
    const polls = [undefined, { success: false }, lastGood, status({ state: "idle", log: [] })];

    let data = { updater: lastGood };
    for (const payload of polls) {
      const { readUpdaterPollResult } = await import("./updater-progress");
      const result = await readUpdaterPollResult(async () => payload, 50);
      if (result.ok) {
        data = { updater: result.updater };
      }
      expect(data.updater.state).toBeDefined();
      expect(typeof data.updater.state).toBe("string");
    }
    expect(data.updater.state).toBe("idle");
  });
});
