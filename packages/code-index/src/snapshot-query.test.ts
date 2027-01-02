import { describe, expect, it } from "vitest";
import {
  PARTIAL_INDEX_NOTICE,
  selectPreferredSnapshot,
  USABLE_SNAPSHOT_STATUSES,
} from "./snapshot-query";

describe("selectPreferredSnapshot", () => {
  it("prefers ready over a newer partial", () => {
    const result = selectPreferredSnapshot([
      { id: "partial", status: "partial" },
      { id: "ready", status: "ready" },
    ]);

    expect(result?.snapshot.id).toBe("ready");
    expect(result?.notice).toBeNull();
  });

  it("falls back to partial with a visible notice", () => {
    const result = selectPreferredSnapshot([
      { id: "running", status: "running" },
      { id: "partial", status: "partial" },
      { id: "error", status: "error" },
    ]);

    expect(result?.snapshot.id).toBe("partial");
    expect(result?.notice).toBe(PARTIAL_INDEX_NOTICE);
  });

  it("returns null when no usable snapshot exists", () => {
    expect(selectPreferredSnapshot([{ id: "running", status: "running" }])).toBeNull();
    expect(selectPreferredSnapshot([])).toBeNull();
  });

  it("lists ready and partial as usable statuses", () => {
    expect(USABLE_SNAPSHOT_STATUSES).toEqual(["ready", "partial"]);
  });
});
