/** Snapshot statuses that have usable index data for map/city/modularity views. */
export const USABLE_SNAPSHOT_STATUSES = ["ready", "partial"] as const;
export type UsableSnapshotStatus = (typeof USABLE_SNAPSHOT_STATUSES)[number];

export const PARTIAL_INDEX_NOTICE =
  "Showing a partial index. Git history may be missing. Re-index to refresh.";

export function isUsableSnapshotStatus(status: string): status is UsableSnapshotStatus {
  return status === "ready" || status === "partial";
}

/**
 * Prefer the newest ready snapshot; otherwise fall back to the newest partial
 * so views are never blank when index data exists.
 */
export function selectPreferredSnapshot<T extends { status: string }>(
  snapshots: T[],
): { snapshot: T; notice: string | null } | null {
  const ready = snapshots.find((snap) => snap.status === "ready");
  if (ready) return { snapshot: ready, notice: null };

  const partial = snapshots.find((snap) => snap.status === "partial");
  if (partial) return { snapshot: partial, notice: PARTIAL_INDEX_NOTICE };

  return null;
}
