import type { UpdaterStatus } from "@gitzmo/core";

export const UPDATER_POLL_INTERVAL_MS = 2_000;
export const UPDATER_POLL_TIMEOUT_MS = 8_000;
export const UPDATER_POLL_MAX_BACKOFF_MS = 16_000;
export const HEALTHZ_TIMEOUT_MS = 5_000;
export const VERSION_WATCH_TIMEOUT_MS = 15 * 60_000;
export const RECONNECTING_MESSAGE = "Reconnecting while the app restarts.";
export const VERSION_WATCH_TIMEOUT_MESSAGE =
  "The new version did not come online in time. Reload the page to continue.";
export const SUCCEEDED_RESTART_MESSAGE =
  "Update finished. The app is restarting. This page will reload when the new version is live.";
export const UPDATED_TO_STORAGE_KEY = "gitzmo.updatedTo";
export const RELOADED_FOR_STORAGE_KEY = "gitzmo.reloadedFor";
export const STARTING_SHA_STORAGE_KEY = "gitzmo.updateStartedFrom";

const UPDATER_STATES = new Set<UpdaterStatus["state"]>([
  "idle",
  "running",
  "succeeded",
  "failed",
  "unavailable",
]);

/** In-memory fallback when sessionStorage is blocked or throws. */
const memoryStorage = new Map<string, string>();

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function defaultStorage(): StorageLike {
  try {
    return sessionStorage;
  } catch {
    return {
      getItem: () => null,
      setItem: () => {
        throw new Error("sessionStorage unavailable");
      },
      removeItem: () => {
        throw new Error("sessionStorage unavailable");
      },
    };
  }
}

export function resetMemoryStorageForTests(): void {
  memoryStorage.clear();
}

export function storageGet(key: string, storage: StorageLike = defaultStorage()): string | null {
  try {
    const value = storage.getItem(key);
    if (value != null) {
      memoryStorage.set(key, value);
      return value;
    }
  } catch {
    // Fall through to memory.
  }
  return memoryStorage.get(key) ?? null;
}

export function storageSet(
  key: string,
  value: string,
  storage: StorageLike = defaultStorage(),
): void {
  memoryStorage.set(key, value);
  try {
    storage.setItem(key, value);
  } catch {
    // Memory already holds the value.
  }
}

export function storageRemove(key: string, storage: StorageLike = defaultStorage()): void {
  memoryStorage.delete(key);
  try {
    storage.removeItem(key);
  } catch {
    // Memory already cleared.
  }
}

/** True when a polling payload has a known updater state and a string log array. */
export function isUpdaterProgress(value: unknown): value is UpdaterStatus {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (
    typeof record.state !== "string" ||
    !UPDATER_STATES.has(record.state as UpdaterStatus["state"])
  ) {
    return false;
  }
  if (!Array.isArray(record.log)) return false;
  return record.log.every((line) => typeof line === "string");
}

export type UpdaterPollRead =
  | { ok: true; updater: UpdaterStatus }
  | { ok: false; reason: "invalid" | "error" | "timeout" };

export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(Object.assign(new Error("Request timed out"), { name: "TimeoutError" }));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function readUpdaterPollResult(
  fetchProgress: () => Promise<unknown>,
  timeoutMs: number = UPDATER_POLL_TIMEOUT_MS,
): Promise<UpdaterPollRead> {
  try {
    const result = await withTimeout(fetchProgress(), timeoutMs);
    if (isUpdaterProgress(result)) {
      return { ok: true, updater: result };
    }
    return { ok: false, reason: "invalid" };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.message === "Request timed out")
    ) {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "error" };
  }
}

export function updaterSawActivity(state: UpdaterStatus["state"]): boolean {
  return state === "running" || state === "succeeded";
}

/** Compare short and full SHAs, treating prefixes as the same commit. */
export function shaMatches(left: string, right: string): boolean {
  const a = left.trim().toLowerCase();
  const b = right.trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}

export function backoffDelayMs(consecutiveFailures: number): number {
  if (consecutiveFailures <= 0) return UPDATER_POLL_INTERVAL_MS;
  const exponent = Math.min(consecutiveFailures, 3);
  return Math.min(UPDATER_POLL_INTERVAL_MS * 2 ** exponent, UPDATER_POLL_MAX_BACKOFF_MS);
}

export type UpdatePollSession = {
  lastGood: UpdaterStatus;
  sawActivity: boolean;
  watchingVersion: boolean;
  reconnecting: boolean;
  consecutiveFailures: number;
  watchStartedAt: number | null;
  stopped: boolean;
  timedOut: boolean;
  failedMessage: string | null;
  statusMessage: string | null;
};

export function createUpdatePollSession(
  initial: UpdaterStatus,
  now = Date.now(),
  options?: { forceActivity?: boolean },
): UpdatePollSession {
  const forceActivity = Boolean(options?.forceActivity);
  // Start-update / first-poll races can return unavailable while the update is underway.
  const sawActivity = forceActivity || updaterSawActivity(initial.state);
  const unavailableDuringUpdate = forceActivity && initial.state === "unavailable";

  return {
    lastGood: initial,
    sawActivity,
    watchingVersion: initial.state === "succeeded" || unavailableDuringUpdate,
    reconnecting: unavailableDuringUpdate,
    consecutiveFailures: unavailableDuringUpdate ? 1 : 0,
    watchStartedAt: initial.state === "succeeded" || unavailableDuringUpdate ? now : null,
    stopped: false,
    timedOut: false,
    failedMessage: null,
    statusMessage: initial.state === "succeeded" ? SUCCEEDED_RESTART_MESSAGE : null,
  };
}

function startVersionWatch(session: UpdatePollSession, now: number): UpdatePollSession {
  return {
    ...session,
    watchingVersion: true,
    watchStartedAt: session.watchStartedAt ?? now,
  };
}

export function applyUpdaterPoll(
  session: UpdatePollSession,
  result: UpdaterPollRead,
  now = Date.now(),
): UpdatePollSession {
  if (session.stopped) return session;

  if (!result.ok) {
    const next = {
      ...session,
      reconnecting: true,
      consecutiveFailures: session.consecutiveFailures + 1,
    };
    return session.sawActivity || session.watchingVersion ? startVersionWatch(next, now) : next;
  }

  const updater = result.updater;

  // Race: first poll returns unavailable after the user started an update.
  if (updater.state === "unavailable" && session.sawActivity) {
    return startVersionWatch(
      {
        ...session,
        reconnecting: true,
        consecutiveFailures: session.consecutiveFailures + 1,
      },
      now,
    );
  }

  if (updater.state === "unavailable" && !session.sawActivity) {
    return {
      ...session,
      lastGood: updater,
      reconnecting: false,
      consecutiveFailures: 0,
      stopped: true,
    };
  }

  const sawActivity = session.sawActivity || updaterSawActivity(updater.state);
  let next: UpdatePollSession = {
    ...session,
    lastGood: updater,
    sawActivity,
    reconnecting: false,
    consecutiveFailures: 0,
    failedMessage: null,
  };

  if (updater.state === "failed") {
    return {
      ...next,
      watchingVersion: false,
      stopped: true,
      failedMessage: updater.message || "Update failed",
    };
  }

  if (updater.state === "succeeded" || (sawActivity && updater.state === "idle")) {
    next = startVersionWatch(next, now);
    if (updater.state === "succeeded") {
      next = { ...next, statusMessage: SUCCEEDED_RESTART_MESSAGE };
    }
    return next;
  }

  if (updater.state === "running") {
    return next;
  }

  if (next.watchingVersion) return next;
  return { ...next, stopped: true };
}

export function nextPollDelayMs(session: UpdatePollSession): number {
  return backoffDelayMs(session.consecutiveFailures);
}

export function isVersionWatchTimedOut(session: UpdatePollSession, now = Date.now()): boolean {
  if (!session.watchingVersion || session.watchStartedAt == null) return false;
  return now - session.watchStartedAt >= VERSION_WATCH_TIMEOUT_MS;
}

export function applyVersionWatchTimeout(session: UpdatePollSession): UpdatePollSession {
  return {
    ...session,
    stopped: true,
    timedOut: true,
    reconnecting: false,
    statusMessage: VERSION_WATCH_TIMEOUT_MESSAGE,
  };
}

/**
 * When an update fails or times out without a new live version, drop the starting-SHA
 * marker so a later visit does not keep polling for a reload.
 */
export function clearStartingShaIfUpdateEnded(
  session: UpdatePollSession,
  storage: StorageLike = defaultStorage(),
): void {
  if (session.failedMessage || session.timedOut) {
    clearStartingSha(storage);
  }
}

/** Reload once the live SHA differs from the SHA that was running when the update started. */
export function shouldReloadForLiveVersion(options: {
  liveSha: string | null;
  startingSha: string;
}): boolean {
  const live = options.liveSha?.trim() ?? "";
  if (!live) return false;
  return !shaMatches(live, options.startingSha);
}

export function parseHealthzGitSha(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const sha = (body as { gitSha?: unknown }).gitSha;
  return typeof sha === "string" && sha.length > 0 ? sha : null;
}

export async function fetchRunningGitSha(
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = HEALTHZ_TIMEOUT_MS,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl("/healthz", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return parseHealthzGitSha(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function updatedToMessage(sha: string): string {
  return `Updated to ${sha}`;
}

export function readUpdatedToMessage(storage: StorageLike = defaultStorage()): string | null {
  try {
    const sha = storageGet(UPDATED_TO_STORAGE_KEY, storage);
    if (!sha) return null;
    storageRemove(UPDATED_TO_STORAGE_KEY, storage);
    return updatedToMessage(sha);
  } catch {
    return null;
  }
}

export function rememberUpdatedTo(sha: string, storage: StorageLike = defaultStorage()): void {
  try {
    storageSet(UPDATED_TO_STORAGE_KEY, sha, storage);
  } catch {
    storageSet(UPDATED_TO_STORAGE_KEY, sha);
  }
}

export function rememberStartingSha(sha: string, storage: StorageLike = defaultStorage()): void {
  try {
    storageSet(STARTING_SHA_STORAGE_KEY, sha, storage);
  } catch {
    storageSet(STARTING_SHA_STORAGE_KEY, sha);
  }
}

export function readStartingSha(storage: StorageLike = defaultStorage()): string | null {
  try {
    return storageGet(STARTING_SHA_STORAGE_KEY, storage);
  } catch {
    return memoryStorage.get(STARTING_SHA_STORAGE_KEY) ?? null;
  }
}

export function clearStartingSha(storage: StorageLike = defaultStorage()): void {
  try {
    storageRemove(STARTING_SHA_STORAGE_KEY, storage);
  } catch {
    memoryStorage.delete(STARTING_SHA_STORAGE_KEY);
  }
}

export function hasReloadedFor(liveSha: string, storage: StorageLike = defaultStorage()): boolean {
  try {
    const stored = storageGet(RELOADED_FOR_STORAGE_KEY, storage);
    return Boolean(stored && shaMatches(stored, liveSha));
  } catch {
    const stored = memoryStorage.get(RELOADED_FOR_STORAGE_KEY);
    return Boolean(stored && shaMatches(stored, liveSha));
  }
}

export function markReloadedFor(liveSha: string, storage: StorageLike = defaultStorage()): void {
  try {
    storageSet(RELOADED_FOR_STORAGE_KEY, liveSha, storage);
  } catch {
    storageSet(RELOADED_FOR_STORAGE_KEY, liveSha);
  }
}

export function clearReloadedFor(storage: StorageLike = defaultStorage()): void {
  try {
    storageRemove(RELOADED_FOR_STORAGE_KEY, storage);
  } catch {
    memoryStorage.delete(RELOADED_FOR_STORAGE_KEY);
  }
}

/** Returns the live SHA to reload for, or null when this live SHA already reloaded. */
export function consumeReloadIfReady(options: {
  liveSha: string | null;
  startingSha: string;
  storage?: StorageLike;
}): string | null {
  try {
    if (!shouldReloadForLiveVersion(options)) return null;
    const liveSha = options.liveSha?.trim() ?? "";
    if (!liveSha) return null;
    const storage = options.storage ?? defaultStorage();
    if (hasReloadedFor(liveSha, storage)) return null;
    markReloadedFor(liveSha, storage);
    rememberUpdatedTo(liveSha, storage);
    return liveSha;
  } catch {
    const liveSha = options.liveSha?.trim() ?? "";
    if (!liveSha || !shouldReloadForLiveVersion(options)) return null;
    if (hasReloadedFor(liveSha)) return null;
    markReloadedFor(liveSha);
    rememberUpdatedTo(liveSha);
    return liveSha;
  }
}

export type InitialUpdateUi = {
  message: string | null;
  shouldPoll: boolean;
};

/**
 * After a successful reload the updater may still report succeeded/running briefly.
 * Decide finished UI from one-time markers (`updatedTo` / starting SHA) that are
 * consumed on this render. `reloadedFor` is only a reload-loop guard and must not
 * suppress polling on later visits.
 */
export function resolveInitialUpdateUi(options: {
  pageSha: string;
  updater: UpdaterStatus;
  liveSha: string | null;
  storage?: StorageLike;
}): InitialUpdateUi {
  const storage = options.storage ?? defaultStorage();
  const startingSha = readStartingSha(storage);
  const updatedToSha = (() => {
    try {
      const sha = storageGet(UPDATED_TO_STORAGE_KEY, storage);
      if (!sha) return null;
      storageRemove(UPDATED_TO_STORAGE_KEY, storage);
      return sha;
    } catch {
      return null;
    }
  })();

  const live = options.liveSha?.trim() ?? "";
  const finishedBecauseLiveMoved =
    Boolean(live) && startingSha != null && !shaMatches(live, startingSha);
  const finishedBecausePageIsNew = startingSha != null && !shaMatches(options.pageSha, startingSha);
  const justFinishedOurUpdate =
    updatedToSha != null || finishedBecauseLiveMoved || finishedBecausePageIsNew;

  if (justFinishedOurUpdate) {
    const sha = updatedToSha || live || options.pageSha || "";
    clearStartingSha(storage);
    return {
      message: sha ? updatedToMessage(sha) : null,
      shouldPoll: false,
    };
  }

  // No one-time success marker: poll our in-flight update, or an update started elsewhere.
  const pendingUpdate = Boolean(startingSha);
  const shouldPoll = pendingUpdate || updaterSawActivity(options.updater.state);

  return {
    message: options.updater.state === "succeeded" && shouldPoll ? SUCCEEDED_RESTART_MESSAGE : null,
    shouldPoll,
  };
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
