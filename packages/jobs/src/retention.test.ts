import { describe, expect, it } from "vitest";
import { readRetentionPolicy, selectSnapshotsToPrune } from "./retention";

function snap(id: string, daysAgo: number, status = "ready") {
  const createdAt = new Date(Date.UTC(2026, 2, 27) - daysAgo * 24 * 60 * 60 * 1000);
  return {
    id,
    status,
    indexedAt: createdAt,
    createdAt,
  };
}

describe("selectSnapshotsToPrune", () => {
  const now = new Date(Date.UTC(2026, 2, 27));

  it("never deletes the latest active snapshot", () => {
    const rows = [snap("newest", 1), snap("mid", 40), snap("old", 120), snap("ancient", 200)];
    const prune = selectSnapshotsToPrune(rows, {
      retainDays: 90,
      keepLatestPerRepo: 2,
      now,
    });
    expect(prune).not.toContain("newest");
    expect(prune).toContain("old");
    expect(prune).toContain("ancient");
    expect(prune).not.toContain("mid");
  });

  it("keeps the newest N even when they are older than the window", () => {
    const rows = [snap("a", 100), snap("b", 110), snap("c", 120), snap("d", 130)];
    const prune = selectSnapshotsToPrune(rows, {
      retainDays: 30,
      keepLatestPerRepo: 3,
      now,
    });
    expect(prune).toEqual(["d"]);
    expect(prune).not.toContain("a");
  });

  it("keeps everything inside the retention window", () => {
    const rows = [snap("a", 1), snap("b", 10), snap("c", 20)];
    const prune = selectSnapshotsToPrune(rows, {
      retainDays: 90,
      keepLatestPerRepo: 1,
      now,
    });
    expect(prune).toEqual([]);
  });

  it("returns empty for an empty repo", () => {
    expect(selectSnapshotsToPrune([], { retainDays: 90, keepLatestPerRepo: 5, now })).toEqual([]);
  });
});

describe("readRetentionPolicy", () => {
  it("uses sensible defaults", () => {
    expect(readRetentionPolicy({})).toEqual({
      retainDays: 90,
      keepLatestPerRepo: 5,
    });
  });

  it("reads env overrides", () => {
    expect(
      readRetentionPolicy({
        GITZMO_RETENTION_DAYS: "45",
        GITZMO_RETENTION_KEEP_SNAPSHOTS: "3",
      }),
    ).toEqual({ retainDays: 45, keepLatestPerRepo: 3 });
  });
});
