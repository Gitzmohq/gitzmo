import { describe, expect, it } from "vitest";
import {
  clampProgress,
  completeProgress,
  loadedAnnouncement,
  NAV_PROGRESS_MAX_TRICKLE,
  NAV_PROGRESS_MINIMUM,
  startProgress,
  trickleProgress,
} from "./navigation-progress";

describe("navigation-progress helpers", () => {
  it("starts at the NProgress minimum", () => {
    expect(startProgress()).toBe(NAV_PROGRESS_MINIMUM);
  });

  it("completes at 100%", () => {
    expect(completeProgress()).toBe(1);
  });

  it("clamps progress into range", () => {
    expect(clampProgress(-1)).toBe(0);
    expect(clampProgress(2)).toBe(1);
    expect(clampProgress(0.4)).toBe(0.4);
  });

  it("trickles upward without exceeding the soft cap", () => {
    let value = startProgress();
    for (let i = 0; i < 40; i += 1) {
      const next = trickleProgress(value);
      expect(next).toBeGreaterThanOrEqual(value);
      expect(next).toBeLessThanOrEqual(NAV_PROGRESS_MAX_TRICKLE);
      value = next;
    }
    expect(value).toBeGreaterThan(NAV_PROGRESS_MINIMUM);
  });

  it("prefers a cleaned page title for the loaded announcement", () => {
    expect(loadedAnnouncement("Repositories | Gitzmo")).toBe("Repositories");
    expect(loadedAnnouncement("Gitzmo")).toBe("Page loaded");
    expect(loadedAnnouncement("")).toBe("Page loaded");
  });
});
