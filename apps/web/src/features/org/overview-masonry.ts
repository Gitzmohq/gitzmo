/** Logical pixel height of each persisted / snap masonry row unit. */
export const OVERVIEW_MASONRY_ROW_UNIT_PX = 8;

/** Physical CSS grid track used for pixel-accurate packing (row-gap is 0). */
export const OVERVIEW_MASONRY_TRACK_PX = 1;

/** Absolute floor so a resized tile cannot collapse to an unusable strip. */
export const OVERVIEW_ABSOLUTE_MIN_ROW_SPAN = 6;

/** Soft ceiling so a runaway drag cannot create an endless page. */
export const OVERVIEW_MAX_ROW_SPAN = 96;

/** Default Overview grid gap (1rem). Packing uses the computed column-gap at runtime. */
export const OVERVIEW_GRID_GAP_PX = 16;

export type OverviewMasonryItemInput = {
  id: string;
  colSpan: number;
  heightPx: number;
};

export type OverviewMasonryPlacement = {
  id: string;
  /** 0-based column index. */
  columnStart: number;
  colSpan: number;
  /** Top edge in CSS grid tracks (px with 1px tracks). */
  topPx: number;
  heightPx: number;
};

/**
 * Convert a measured tile height into a logical CSS grid row span.
 * Kept for persistence / drag snap math against the 8px unit model.
 */
export function overviewMasonryRowSpan(
  heightPx: number,
  rowGapPx: number,
  rowUnitPx = OVERVIEW_MASONRY_ROW_UNIT_PX,
): number {
  const height = Number.isFinite(heightPx) ? Math.max(0, heightPx) : 0;
  const gap = Number.isFinite(rowGapPx) ? Math.max(0, rowGapPx) : 0;
  const unit = rowUnitPx > 0 ? rowUnitPx : OVERVIEW_MASONRY_ROW_UNIT_PX;
  return Math.max(1, Math.ceil((height + gap) / (unit + gap)));
}

/** Pixel height of a logical row span on the legacy unit+gap track model. */
export function overviewRowSpanToHeightPx(
  span: number,
  rowGapPx: number,
  rowUnitPx = OVERVIEW_MASONRY_ROW_UNIT_PX,
): number {
  const rows = Math.max(1, Math.round(Number.isFinite(span) ? span : 1));
  const gap = Number.isFinite(rowGapPx) ? Math.max(0, rowGapPx) : 0;
  const unit = rowUnitPx > 0 ? rowUnitPx : OVERVIEW_MASONRY_ROW_UNIT_PX;
  return rows * unit + Math.max(0, rows - 1) * gap;
}

/** Pixel pitch of one masonry row step, including the gap after each track. */
export function overviewMasonryRowPitch(
  rowGapPx: number,
  rowUnitPx = OVERVIEW_MASONRY_ROW_UNIT_PX,
): number {
  const gap = Number.isFinite(rowGapPx) ? Math.max(0, rowGapPx) : 0;
  const unit = rowUnitPx > 0 ? rowUnitPx : OVERVIEW_MASONRY_ROW_UNIT_PX;
  return unit + gap;
}

/**
 * Snap a dragged height (content box) onto an integer masonry row span.
 * Pointer deltas are converted with the same pitch the packer uses for snaps.
 */
export function overviewRowSpanFromHeight(
  heightPx: number,
  rowGapPx: number,
  rowUnitPx = OVERVIEW_MASONRY_ROW_UNIT_PX,
  minSpan = OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
): number {
  const span = overviewMasonryRowSpan(heightPx, rowGapPx, rowUnitPx);
  return clampOverviewRowSpan(span, minSpan);
}

export function clampOverviewRowSpan(
  value: number,
  minSpan = OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
  maxSpan = OVERVIEW_MAX_ROW_SPAN,
): number {
  const min = Math.max(1, Math.floor(minSpan));
  const max = Math.max(min, Math.floor(maxSpan));
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Choose the grid row span for a tile (logical units for persistence / chrome).
 * Auto mode is exactly the measured content span (no padding rows).
 * Manual mode uses the saved span and may be shorter than content (scroll inside).
 */
export function resolveOverviewTileRowSpan(options: {
  measuredSpan: number;
  minSpan?: number;
  userRowSpan?: number | null;
}): number {
  if (options.userRowSpan == null) {
    const measured = Number.isFinite(options.measuredSpan)
      ? Math.max(1, Math.round(options.measuredSpan))
      : 1;
    return Math.min(OVERVIEW_MAX_ROW_SPAN, measured);
  }
  const resizeMin = options.minSpan ?? OVERVIEW_ABSOLUTE_MIN_ROW_SPAN;
  return clampOverviewRowSpan(options.userRowSpan, resizeMin);
}

/** Resolve the pixel height a tile should occupy in the packed grid. */
export function resolveOverviewTileHeightPx(options: {
  measuredHeightPx: number;
  gapPx: number;
  userRowSpan?: number | null;
  minSpan?: number;
  rowUnitPx?: number;
}): number {
  const measured = Number.isFinite(options.measuredHeightPx)
    ? Math.max(1, Math.ceil(options.measuredHeightPx))
    : 1;
  if (options.userRowSpan == null) {
    return measured;
  }
  const minSpan = options.minSpan ?? OVERVIEW_ABSOLUTE_MIN_ROW_SPAN;
  const span = clampOverviewRowSpan(options.userRowSpan, minSpan);
  return Math.max(
    1,
    overviewRowSpanToHeightPx(
      span,
      options.gapPx,
      options.rowUnitPx ?? OVERVIEW_MASONRY_ROW_UNIT_PX,
    ),
  );
}

type OccupiedRange = { start: number; end: number };

function rangesOverlap(a: OccupiedRange, b: OccupiedRange): boolean {
  return a.start < b.end && b.start < a.end;
}

function canPlaceInColumns(
  occupied: OccupiedRange[][],
  columnStart: number,
  colSpan: number,
  top: number,
  heightPx: number,
  gap: number,
): boolean {
  const range = { start: top, end: top + heightPx + gap };
  for (let c = columnStart; c < columnStart + colSpan; c += 1) {
    const ranges = occupied[c] ?? [];
    if (ranges.some((entry) => rangesOverlap(entry, range))) return false;
  }
  return true;
}

function candidateTopsForColumns(
  occupied: OccupiedRange[][],
  columnStart: number,
  colSpan: number,
): number[] {
  const tops = new Set<number>([0]);
  for (let c = columnStart; c < columnStart + colSpan; c += 1) {
    for (const range of occupied[c] ?? []) {
      tops.add(range.end);
    }
  }
  return [...tops].sort((a, b) => a - b);
}

/**
 * Pack tiles into columns so stacked tiles keep at most `gapPx` between the
 * previous tile's bottom and the next tile's top whenever a hole can be filled.
 * Occupied ranges include the trailing gap so the next card cannot sit closer.
 */
export function packOverviewMasonry(
  items: readonly OverviewMasonryItemInput[],
  columnCount: number,
  gapPx: number,
): OverviewMasonryPlacement[] {
  const cols = Math.max(1, Math.floor(columnCount) || 1);
  const gap = Number.isFinite(gapPx) ? Math.max(0, gapPx) : 0;
  const occupied: OccupiedRange[][] = Array.from({ length: cols }, () => []);
  const placements: OverviewMasonryPlacement[] = [];

  for (const item of items) {
    const colSpan = Math.min(cols, Math.max(1, Math.floor(item.colSpan) || 1));
    const heightPx = Math.max(1, Math.ceil(Number.isFinite(item.heightPx) ? item.heightPx : 1));
    let bestCol = 0;
    let bestTop = Number.POSITIVE_INFINITY;

    for (let col = 0; col <= cols - colSpan; col += 1) {
      for (const top of candidateTopsForColumns(occupied, col, colSpan)) {
        if (!canPlaceInColumns(occupied, col, colSpan, top, heightPx, gap)) continue;
        if (top < bestTop || (top === bestTop && col < bestCol)) {
          bestTop = top;
          bestCol = col;
        }
        break;
      }
    }

    const topPx = Number.isFinite(bestTop) ? bestTop : 0;
    placements.push({
      id: item.id,
      columnStart: bestCol,
      colSpan,
      topPx,
      heightPx,
    });

    const range = { start: topPx, end: topPx + heightPx + gap };
    for (let c = bestCol; c < bestCol + colSpan; c += 1) {
      let bucket = occupied[c];
      if (!bucket) {
        bucket = [];
        occupied[c] = bucket;
      }
      bucket.push(range);
      bucket.sort((a, b) => a.start - b.start);
    }
  }

  return placements;
}

/**
 * Close holes left when a wider tile waits on a taller sibling column.
 * Extends a tile only up to the nearest following tile in ANY column it covers,
 * so a multi-column stretch cannot overlap a one-column neighbor.
 * Extra height is absorbed inside the card (same as a manual taller resize).
 */
export function tightenOverviewMasonryColumnGaps(
  placements: readonly OverviewMasonryPlacement[],
  columnCount: number,
  gapPx: number,
): OverviewMasonryPlacement[] {
  const cols = Math.max(1, Math.floor(columnCount) || 1);
  const gap = Number.isFinite(gapPx) ? Math.max(0, gapPx) : 0;
  const next = placements.map((item) => ({ ...item }));

  for (const current of next) {
    let maxBottom = Number.POSITIVE_INFINITY;
    for (let col = current.columnStart; col < current.columnStart + current.colSpan; col += 1) {
      if (col < 0 || col >= cols) continue;
      const below = next
        .filter(
          (item) =>
            item.id !== current.id &&
            col >= item.columnStart &&
            col < item.columnStart + item.colSpan &&
            item.topPx > current.topPx + 0.01,
        )
        .sort((a, b) => a.topPx - b.topPx || a.id.localeCompare(b.id))[0];
      if (!below) continue;
      maxBottom = Math.min(maxBottom, below.topPx - gap);
    }
    if (!Number.isFinite(maxBottom)) continue;
    const currentBottom = current.topPx + current.heightPx;
    if (maxBottom > currentBottom) {
      current.heightPx = Math.max(1, maxBottom - current.topPx);
    }
  }

  return next;
}

/**
 * Vertical gaps between consecutive tiles that share a column, in paint order.
 * Used to assert the packing invariant (every gap <= configured gap).
 */
export function overviewMasonryVerticalGaps(
  placements: readonly OverviewMasonryPlacement[],
  columnCount: number,
): number[] {
  const cols = Math.max(1, Math.floor(columnCount) || 1);
  const gaps: number[] = [];

  for (let col = 0; col < cols; col += 1) {
    const stack = placements
      .filter((item) => col >= item.columnStart && col < item.columnStart + item.colSpan)
      .sort((a, b) => a.topPx - b.topPx || a.id.localeCompare(b.id));

    for (let i = 1; i < stack.length; i += 1) {
      const prev = stack[i - 1];
      const next = stack[i];
      if (!prev || !next) continue;
      // Skip duplicates when a wide tile is listed once but appears in multiple cols.
      if (prev.id === next.id) continue;
      gaps.push(next.topPx - (prev.topPx + prev.heightPx));
    }
  }

  return gaps;
}

/** True when every vertical gap in a packed layout is at most `gapPx` (and non-negative). */
export function overviewMasonryRespectsGapInvariant(
  placements: readonly OverviewMasonryPlacement[],
  columnCount: number,
  gapPx: number,
): boolean {
  const gap = Number.isFinite(gapPx) ? Math.max(0, gapPx) : 0;
  return overviewMasonryVerticalGaps(placements, columnCount).every(
    (value) => value >= 0 && value <= gap + 0.01,
  );
}

function sumVerticalBox(el: HTMLElement): number {
  const styles = window.getComputedStyle(el);
  const margin =
    (Number.parseFloat(styles.marginTop) || 0) + (Number.parseFloat(styles.marginBottom) || 0);
  return Math.max(el.scrollHeight, el.offsetHeight, naturalContentHeight(el), 0) + margin;
}

/**
 * Read an element's natural block size even when a short flex/grid ancestor has
 * shrunk it. Tables and lists keep their full scrollHeight while the flex item
 * box reports only the clipped offsetHeight.
 */
export function naturalContentHeight(el: HTMLElement): number {
  const styles = window.getComputedStyle(el);
  const padding =
    (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
  const gap = Number.parseFloat(styles.rowGap || styles.columnGap || styles.gap || "0") || 0;

  // Tables report a reliable scrollHeight even inside overflow:hidden flex chains.
  if (el.tagName === "TABLE" || el.classList.contains("data-table")) {
    return Math.max(el.scrollHeight, el.offsetHeight, 0);
  }

  const children = Array.from(el.children) as HTMLElement[];
  if (children.length === 0) {
    return Math.max(el.scrollHeight, el.offsetHeight, 0);
  }

  let total = padding;
  children.forEach((child, index) => {
    total += Math.max(child.scrollHeight, child.offsetHeight, naturalContentHeight(child), 0);
    if (index < children.length - 1) total += gap;
  });
  return Math.max(total, el.scrollHeight, el.offsetHeight, 0);
}

/**
 * Measure a widget cell's natural content height for masonry packing.
 * Only sums toolbar + content host sizes. Never reads the cell's own box:
 * a previously stretched grid area would otherwise feed a grow-only loop.
 */
export function measureOverviewWidgetCellHeight(cell: HTMLElement): number {
  const styles = window.getComputedStyle(cell);
  const padding =
    (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
  const innerGap = Number.parseFloat(styles.rowGap || styles.gap || "0") || 0;

  const toolbar = cell.querySelector<HTMLElement>(":scope > .overview-widget-toolbar");
  const body = cell.querySelector<HTMLElement>(":scope > .overview-widget-body");
  const host =
    body?.querySelector<HTMLElement>(":scope > .overview-widget-span-host") ??
    body?.querySelector<HTMLElement>(".overview-widget-span-host");
  const panel =
    host?.querySelector<HTMLElement>(
      ":scope > .overview-widget, :scope > .gz-overview-panel, :scope > .gitzmo-panel",
    ) ?? body?.querySelector<HTMLElement>(".overview-widget, .gz-overview-panel, .gitzmo-panel");
  const heading = panel?.querySelector<HTMLElement>(".panel-heading");
  const table = panel?.querySelector<HTMLElement>("table, .data-table-wrap");

  let content = 0;
  if (toolbar) content += sumVerticalBox(toolbar);
  if (toolbar && body) content += innerGap;

  if (host) {
    // Prefer the span host / panel natural height so tables clipped by a short
    // flex track still contribute their full scrollHeight.
    content += Math.max(
      host.scrollHeight,
      naturalContentHeight(host),
      panel ? naturalContentHeight(panel) : 0,
      0,
    );
  } else if (body) {
    content += Math.max(body.scrollHeight, naturalContentHeight(body), 0);
  } else {
    const children = Array.from(cell.children) as HTMLElement[];
    children.forEach((child, index) => {
      if (child.classList.contains("overview-resize-handle")) return;
      if (child.classList.contains("overview-resize-handle-y")) return;
      if (child.classList.contains("overview-resize-handle-corner")) return;
      content += sumVerticalBox(child);
      if (index < children.length - 1) content += innerGap;
    });
  }

  const measured = Math.max(content + padding, 1);

  // Guardrail for table widgets: never pack to heading-only height when a table exists.
  if (heading && table) {
    const headingHeight = Math.max(heading.scrollHeight, heading.offsetHeight, 0);
    const tableHeight = Math.max(
      table.scrollHeight,
      table.offsetHeight,
      naturalContentHeight(table),
      0,
    );
    if (tableHeight > 0) {
      return Math.max(measured, headingHeight + tableHeight + padding);
    }
  }

  return measured;
}

/** True when a table widget's measured height exceeds its panel heading alone. */
export function overviewTableWidgetTallerThanHeader(options: {
  measuredHeightPx: number;
  headerHeightPx: number;
}): boolean {
  const measured = Number.isFinite(options.measuredHeightPx) ? options.measuredHeightPx : 0;
  const header = Number.isFinite(options.headerHeightPx) ? options.headerHeightPx : 0;
  return measured > header + 1;
}

/**
 * Card fill contract: the visible panel should always occupy the full packed cell
 * height. Extra space stays inside the card; shortage scrolls inside the card.
 */
export function overviewCardFillsPackedCell(options: {
  cellHeightPx: number;
  cardHeightPx: number;
  contentOverflows: boolean;
}): boolean {
  const cell = Math.max(0, options.cellHeightPx);
  const card = Math.max(0, options.cardHeightPx);
  if (options.contentOverflows) {
    // Shorter than content: card matches the cell and scrolls internally.
    return Math.abs(card - cell) <= 1;
  }
  // Auto or taller manual: card fills the cell (no empty grid under the card).
  return card + 0.01 >= cell - 1;
}
