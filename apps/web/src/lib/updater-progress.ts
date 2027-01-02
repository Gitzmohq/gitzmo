import type { UpdaterStatus } from "@gitzmo/core";

export const UPDATER_POLL_INTERVAL_MS = 2_000;
export const UPDATER_POLL_TIMEOUT_MS = 8_000;
export const UPDATER_POLL_MAX_BACKOFF_MS = 16_000;
export const VERSION_WATCH_TIMEOUT_MS = 15 * 60_000;
export const RECONNECTING_MESSAGE = "Reconnecting while the app restarts.";
export const VERSION_WATCH_TIMEOUT_MESSAGE =
  "The new version did not come online in time. Reload the page to continue.";
export const SUCCEEDED_RESTART_MESSAGE =
  "Update finished. The app is restarting. This page will reload when the new version is live.";
export const UPDATED_TO_STORAGE_KEY = "gitzmo.updatedTo";
export const RELOADED_FOR_STORAGE_KEY = "gitzmo.reloadedFor";

const UPDATER_STATES = new Set<UpdaterStatus["state"]>([
  "idle",
  "running",
  "succeeded",
  "failed",
  "unavailable",
]);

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
): UpdatePollSession {
  const sawActivity = updaterSawActivity(initial.state);
  return {
    lastGood: initial,
    sawActivity,
    watchingVersion: initial.state === "succeeded",
    reconnecting: false,
    consecutiveFailures: 0,
    watchStartedAt: initial.state === "succeeded" ? now : null,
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
  if (updater.state === "unavailable" && (session.sawActivity || session.watchingVersion)) {
    return startVersionWatch(
      {
        ...session,
        reconnecting: true,
        consecutiveFailures: session.consecutiveFailures + 1,
      },
      now,
    );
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

export function shouldReloadForLiveVersion(options: {
  liveSha: string | null;
  baselineSha: string;
  targetSha: string | null;
}): boolean {
  const live = options.liveSha?.trim() ?? "";
  if (!live || shaMatches(live, options.baselineSha)) return false;
  if (options.targetSha) return shaMatches(live, options.targetSha);
  return true;
}

export function reloadTargetKey(liveSha: string, targetSha: string | null): string {
  return (targetSha && shaMatches(liveSha, targetSha) ? targetSha : liveSha).trim().toLowerCase();
}

export function parseHealthzGitSha(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const sha = (body as { gitSha?: unknown }).gitSha;
  return typeof sha === "string" && sha.length > 0 ? sha : null;
}

export async function fetchRunningGitSha(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const response = await fetchImpl("/healthz", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    return parseHealthzGitSha(await response.json());
  } catch {
    return null;
  }
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readUpdatedToMessage(storage: StorageLike = sessionStorage): string | null {
  try {
    const sha = storage.getItem(UPDATED_TO_STORAGE_KEY);
    if (!sha) return null;
    storage.removeItem(UPDATED_TO_STORAGE_KEY);
    return `Updated to ${sha}`;
  } catch {
    return null;
  }
}

export function rememberUpdatedTo(sha: string, storage: StorageLike = sessionStorage): void {
  try {
    storage.setItem(UPDATED_TO_STORAGE_KEY, sha);
  } catch {
    // sessionStorage may be unavailable; reload still applies the new build.
  }
}

export function hasReloadedFor(targetKey: string, storage: StorageLike = sessionStorage): boolean {
  try {
    const stored = storage.getItem(RELOADED_FOR_STORAGE_KEY);
    return Boolean(stored && shaMatches(stored, targetKey));
  } catch {
    return false;
  }
}

export function markReloadedFor(targetKey: string, storage: StorageLike = sessionStorage): void {
  try {
    storage.setItem(RELOADED_FOR_STORAGE_KEY, targetKey);
  } catch {
    // Reload still proceeds; a later check also compares the live SHA to baseline.
  }
}

export function clearReloadedFor(storage: StorageLike = sessionStorage): void {
  try {
    storage.removeItem(RELOADED_FOR_STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

/** Returns the live SHA to reload for, or null when this target already reloaded. */
export function consumeReloadIfReady(options: {
  liveSha: string | null;
  baselineSha: string;
  targetSha: string | null;
  storage?: StorageLike;
}): string | null {
  if (!shouldReloadForLiveVersion(options)) return null;
  const liveSha = options.liveSha;
  if (!liveSha) return null;
  const storage = options.storage ?? sessionStorage;
  const key = reloadTargetKey(liveSha, options.targetSha);
  if (hasReloadedFor(key, storage)) return null;
  markReloadedFor(key, storage);
  rememberUpdatedTo(liveSha, storage);
  return liveSha;
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
