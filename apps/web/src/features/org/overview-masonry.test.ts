import { describe, expect, it } from "vitest";
import { overviewMasonryRowSpan } from "./overview-masonry";

describe("overviewMasonryRowSpan", () => {
  it("packs short tiles into fewer row units than tall neighbors", () => {
    expect(overviewMasonryRowSpan(80, 16, 8)).toBe(4);
    expect(overviewMasonryRowSpan(240, 16, 8)).toBe(11);
  });

  it("never returns less than one row", () => {
    expect(overviewMasonryRowSpan(0, 16, 8)).toBe(1);
    expect(overviewMasonryRowSpan(-10, 16, 8)).toBe(1);
  });
});
