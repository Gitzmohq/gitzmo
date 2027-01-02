import { describe, expect, it } from "vitest";
import {
  clampOverviewRowSpan,
  OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
  OVERVIEW_GRID_GAP_PX,
  overviewCardFillsPackedCell,
  overviewMasonryRespectsGapInvariant,
  overviewMasonryRowPitch,
  overviewMasonryRowSpan,
  overviewMasonryVerticalGaps,
  overviewRowSpanFromHeight,
  overviewRowSpanToHeightPx,
  overviewTableWidgetTallerThanHeader,
  packOverviewMasonry,
  resolveOverviewTileHeightPx,
  resolveOverviewTileRowSpan,
  tightenOverviewMasonryColumnGaps,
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

  it("converts logical row spans to the same pixel height the old grid used", () => {
    expect(overviewRowSpanToHeightPx(1, 16, 8)).toBe(8);
    expect(overviewRowSpanToHeightPx(6, 16, 8)).toBe(128);
    expect(overviewRowSpanToHeightPx(4, 16, 8)).toBe(80);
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

  it("resolves auto height in pixels from measured content", () => {
    expect(
      resolveOverviewTileHeightPx({ measuredHeightPx: 173, gapPx: 16, userRowSpan: null }),
    ).toBe(173);
  });

  it("resolves manual height in pixels from the logical row span", () => {
    expect(resolveOverviewTileHeightPx({ measuredHeightPx: 173, gapPx: 16, userRowSpan: 6 })).toBe(
      128,
    );
    expect(resolveOverviewTileHeightPx({ measuredHeightPx: 100, gapPx: 16, userRowSpan: 20 })).toBe(
      overviewRowSpanToHeightPx(20, 16, 8),
    );
  });
});

describe("overview masonry packing gap invariant", () => {
  it("keeps vertical gaps at most the configured gap for same-column stacks", () => {
    const gap = OVERVIEW_GRID_GAP_PX;
    // Same colSpan stacks (including mixed heights and manual sizes) must not exceed gap.
    const placements = packOverviewMasonry(
      [
        { id: "a", colSpan: 1, heightPx: 120 },
        { id: "b", colSpan: 1, heightPx: 80 },
        { id: "c", colSpan: 1, heightPx: 200 },
        {
          id: "d",
          colSpan: 1,
          heightPx: resolveOverviewTileHeightPx({
            measuredHeightPx: 90,
            gapPx: gap,
            userRowSpan: 18,
          }),
        },
        { id: "e", colSpan: 1, heightPx: 140 },
        { id: "f", colSpan: 1, heightPx: 60 },
      ],
      3,
      gap,
    );

    const gaps = overviewMasonryVerticalGaps(placements, 3);
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every((value) => value === gap)).toBe(true);
    expect(overviewMasonryRespectsGapInvariant(placements, 3, gap)).toBe(true);
  });

  it("stacks mixed heights in one column with exactly one gap between cards", () => {
    const gap = 16;
    const placements = packOverviewMasonry(
      [
        { id: "short", colSpan: 1, heightPx: 81 },
        { id: "tall", colSpan: 1, heightPx: 240 },
        { id: "mid", colSpan: 1, heightPx: 133 },
      ],
      1,
      gap,
    );

    expect(placements.map((item) => item.topPx)).toEqual([0, 81 + gap, 81 + gap + 240 + gap]);
    expect(overviewMasonryVerticalGaps(placements, 1)).toEqual([gap, gap]);
    expect(overviewMasonryRespectsGapInvariant(placements, 1, gap)).toBe(true);
  });

  it("fills under a short neighbor instead of waiting on a taller sibling column", () => {
    const gap = 16;
    const placements = packOverviewMasonry(
      [
        { id: "tall", colSpan: 1, heightPx: 220 },
        { id: "short", colSpan: 1, heightPx: 40 },
        { id: "side", colSpan: 1, heightPx: 40 },
        { id: "filler", colSpan: 1, heightPx: 40 },
      ],
      3,
      gap,
    );

    const short = placements.find((item) => item.id === "short");
    const filler = placements.find((item) => item.id === "filler");
    expect(short).toBeTruthy();
    expect(filler).toBeTruthy();
    expect(filler?.columnStart).toBe(short?.columnStart);
    expect(filler?.topPx).toBe((short?.topPx ?? 0) + (short?.heightPx ?? 0) + gap);
    expect(overviewMasonryRespectsGapInvariant(placements, 3, gap)).toBe(true);
  });

  it("does not leave oversized gaps after manual resize heights in a column", () => {
    const gap = 16;
    const placements = packOverviewMasonry(
      [
        {
          id: "resized",
          colSpan: 1,
          heightPx: resolveOverviewTileHeightPx({
            measuredHeightPx: 100,
            gapPx: gap,
            userRowSpan: 24,
          }),
        },
        { id: "below", colSpan: 1, heightPx: 90 },
        { id: "neighbor", colSpan: 1, heightPx: 160 },
      ],
      3,
      gap,
    );

    expect(overviewMasonryRespectsGapInvariant(placements, 3, gap)).toBe(true);
    expect(Math.max(...overviewMasonryVerticalGaps(placements, 3))).toBeLessThanOrEqual(gap);
  });

  it("clamps col spans to the breakpoint column count", () => {
    const placements = packOverviewMasonry([{ id: "wide", colSpan: 3, heightPx: 100 }], 2, 16);
    expect(placements[0]?.colSpan).toBe(2);
    expect(placements[0]?.columnStart).toBe(0);
  });

  it("stretches a short column under a full-width tile so the gap stays at most the grid gap", () => {
    const gap = 16;
    const packed = packOverviewMasonry(
      [
        { id: "left", colSpan: 1, heightPx: 100 },
        { id: "right", colSpan: 2, heightPx: 220 },
        { id: "footer", colSpan: 3, heightPx: 80 },
      ],
      3,
      gap,
    );
    const tightened = tightenOverviewMasonryColumnGaps(packed, 3, gap);
    const left = tightened.find((item) => item.id === "left");
    const footer = tightened.find((item) => item.id === "footer");
    expect(footer?.topPx).toBe((left?.topPx ?? 0) + (left?.heightPx ?? 0) + gap);
    expect(overviewMasonryRespectsGapInvariant(tightened, 3, gap)).toBe(true);
    expect(Math.max(...overviewMasonryVerticalGaps(tightened, 3))).toBe(gap);
  });
});

describe("overview card fills packed cell", () => {
  it("requires the visible card to match the cell when content fits", () => {
    expect(
      overviewCardFillsPackedCell({
        cellHeightPx: 320,
        cardHeightPx: 320,
        contentOverflows: false,
      }),
    ).toBe(true);
    expect(
      overviewCardFillsPackedCell({
        cellHeightPx: 320,
        cardHeightPx: 200,
        contentOverflows: false,
      }),
    ).toBe(false);
  });

  it("requires the card to match the cell when content scrolls inside", () => {
    expect(
      overviewCardFillsPackedCell({
        cellHeightPx: 160,
        cardHeightPx: 160,
        contentOverflows: true,
      }),
    ).toBe(true);
    expect(
      overviewCardFillsPackedCell({
        cellHeightPx: 160,
        cardHeightPx: 240,
        contentOverflows: true,
      }),
    ).toBe(false);
  });
});

describe("overview table widget height", () => {
  it("requires a table widget's measured height to exceed its header", () => {
    const headerHeightPx = 42;
    // Heading-only pack (the regression) must fail the guard.
    expect(
      overviewTableWidgetTallerThanHeader({
        measuredHeightPx: headerHeightPx,
        headerHeightPx,
      }),
    ).toBe(false);
    // A Needs-attention style table body is much taller than the heading.
    expect(
      overviewTableWidgetTallerThanHeader({
        measuredHeightPx: headerHeightPx + 219,
        headerHeightPx,
      }),
    ).toBe(true);
  });

  it("places the next one-column tile into the shortest column", () => {
    const gap = 16;
    const placements = packOverviewMasonry(
      [
        { id: "wide", colSpan: 2, heightPx: 120 },
        { id: "tall", colSpan: 1, heightPx: 300 },
        { id: "next", colSpan: 1, heightPx: 90 },
      ],
      3,
      gap,
    );
    const tall = placements.find((item) => item.id === "tall");
    const next = placements.find((item) => item.id === "next");
    // After wide@cols0-1 and tall@col2, the shortest tops are under `wide`.
    expect(next?.columnStart).not.toBe(tall?.columnStart);
    expect(next?.topPx).toBe(120 + gap);
  });
});
