import { describe, expect, it } from "vitest";
import {
  clampOverviewRowSpan,
  OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
  overviewMasonryRowPitch,
  overviewMasonryRowSpan,
  overviewRowSpanFromHeight,
  resolveOverviewTileRowSpan,
} from "./overview-masonry";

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

describe("overview height resize helpers", () => {
  it("uses unit plus gap as the drag snap pitch", () => {
    expect(overviewMasonryRowPitch(16, 8)).toBe(24);
  });

  it("clamps row spans into the allowed masonry range", () => {
    expect(clampOverviewRowSpan(2)).toBe(OVERVIEW_ABSOLUTE_MIN_ROW_SPAN);
    expect(clampOverviewRowSpan(40)).toBe(40);
    expect(clampOverviewRowSpan(999)).toBe(96);
  });

  it("snaps a measured height onto a row span above the minimum", () => {
    expect(overviewRowSpanFromHeight(80, 16, 8, 6)).toBe(6);
    expect(overviewRowSpanFromHeight(480, 16, 8, 6)).toBe(21);
  });

  it("auto tiles match measured content with no padding rows", () => {
    expect(resolveOverviewTileRowSpan({ measuredSpan: 20, userRowSpan: null })).toBe(20);
    expect(resolveOverviewTileRowSpan({ measuredSpan: 10, minSpan: 14, userRowSpan: null })).toBe(
      10,
    );
    expect(resolveOverviewTileRowSpan({ measuredSpan: 14, minSpan: 18, userRowSpan: null })).toBe(
      14,
    );
  });

  it("honors manual spans for scrollable shrink above the absolute floor", () => {
    expect(resolveOverviewTileRowSpan({ measuredSpan: 22, minSpan: 14, userRowSpan: 16 })).toBe(16);
    expect(resolveOverviewTileRowSpan({ measuredSpan: 22, minSpan: 6, userRowSpan: 8 })).toBe(8);
    expect(resolveOverviewTileRowSpan({ measuredSpan: 22, userRowSpan: 2 })).toBe(
      OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
    );
  });
});
