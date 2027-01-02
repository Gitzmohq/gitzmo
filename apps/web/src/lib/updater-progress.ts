import type { UpdaterStatus } from "@gitzmo/core";

export const UPDATER_POLL_INTERVAL_MS = 2_000;
export const UPDATER_POLL_TIMEOUT_MS = 8_000;
export const RECONNECTING_MESSAGE = "Reconnecting while the app restarts.";
export const UPDATED_TO_STORAGE_KEY = "gitzmo.updatedTo";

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

/** After the sidecar/app restarts, status often resets to idle. */
export function shouldCheckRunningVersion(
  previous: UpdaterStatus,
  next: UpdaterStatus,
  sawActivity: boolean,
): boolean {
  if (!sawActivity) return false;
  if (next.state === "idle" && previous.state !== "idle") return true;
  return false;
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

export function readUpdatedToMessage(
  storage: Pick<Storage, "getItem" | "removeItem"> = sessionStorage,
): string | null {
  try {
    const sha = storage.getItem(UPDATED_TO_STORAGE_KEY);
    if (!sha) return null;
    storage.removeItem(UPDATED_TO_STORAGE_KEY);
    return `Updated to ${sha}`;
  } catch {
    return null;
  }
}

export function rememberUpdatedTo(
  sha: string,
  storage: Pick<Storage, "setItem"> = sessionStorage,
): void {
  try {
    storage.setItem(UPDATED_TO_STORAGE_KEY, sha);
  } catch {
    // sessionStorage may be unavailable; reload still applies the new build.
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
