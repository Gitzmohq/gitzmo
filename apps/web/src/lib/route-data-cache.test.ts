import { describe, expect, it } from "vitest";
import { readRouteCache, writeRouteCache } from "./route-data-cache";

describe("route data cache", () => {
  it("returns values before expiry and misses afterward", () => {
    const now = 1_000_000;
    const entry = writeRouteCache({ ok: true }, 5_000, now);
    expect(readRouteCache(entry, now + 1_000)).toEqual({ ok: true });
    expect(readRouteCache(entry, now + 5_001)).toBeUndefined();
  });
});
