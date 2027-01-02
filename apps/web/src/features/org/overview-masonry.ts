/** Pixel height of each implicit CSS grid row used for masonry packing. */
export const OVERVIEW_MASONRY_ROW_UNIT_PX = 8;

/** Absolute floor so a resized tile cannot collapse to an unusable strip. */
export const OVERVIEW_ABSOLUTE_MIN_ROW_SPAN = 6;

/** Soft ceiling so a runaway drag cannot create an endless page. */
export const OVERVIEW_MAX_ROW_SPAN = 96;

/**
 * Convert a measured tile height into a CSS grid row span so shorter tiles can
 * pack under neighbors instead of waiting for the tallest item in the row.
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
 * Pointer deltas are converted with the same pitch the packer uses.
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
 * Choose the grid row span for a tile.
 * Auto mode grows with content (and a per-widget minimum) so nothing is clipped.
 * Manual mode uses the saved span and may be shorter than content (scroll inside).
 */
export function resolveOverviewTileRowSpan(options: {
  measuredSpan: number;
  minSpan: number;
  userRowSpan?: number | null;
}): number {
  const autoMin = clampOverviewRowSpan(options.minSpan);
  if (options.userRowSpan == null) {
    return clampOverviewRowSpan(Math.max(options.measuredSpan, autoMin), autoMin);
  }
  return clampOverviewRowSpan(options.userRowSpan, OVERVIEW_ABSOLUTE_MIN_ROW_SPAN);
}

function sumVerticalBox(el: HTMLElement): number {
  const styles = window.getComputedStyle(el);
  const margin =
    (Number.parseFloat(styles.marginTop) || 0) + (Number.parseFloat(styles.marginBottom) || 0);
  return Math.max(el.scrollHeight, el.offsetHeight, 0) + margin;
}

/**
 * Measure a widget cell's natural content height for masonry packing.
 * Avoids reading sizes while the cell is collapsed to a single 8px track:
 * nested overflow:hidden + stretch alignment otherwise reports a clipped height
 * and the ResizeObserver on the cell never recovers.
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

  let content = 0;
  if (toolbar) content += sumVerticalBox(toolbar);
  if (toolbar && body) content += innerGap;

  if (host) {
    // Prefer the span host: charts remount inside it and its scrollHeight tracks content
    // even when an ancestor grid track is still short.
    content += Math.max(host.scrollHeight, host.offsetHeight, sumContentHeight(host), 0);
  } else if (body) {
    content += Math.max(body.scrollHeight, body.offsetHeight, sumContentHeight(body), 0);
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

  return Math.max(content + padding, cell.scrollHeight, 1);
}

/** Walk direct content children when scrollHeight is collapsed by overflow clipping. */
function sumContentHeight(root: HTMLElement): number {
  const styles = window.getComputedStyle(root);
  const padding =
    (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
  const gap = Number.parseFloat(styles.rowGap || styles.columnGap || styles.gap || "0") || 0;
  const children = Array.from(root.children) as HTMLElement[];
  if (children.length === 0) {
    return Math.max(root.scrollHeight, root.offsetHeight, 0);
  }
  let total = padding;
  children.forEach((child, index) => {
    total += Math.max(child.scrollHeight, child.offsetHeight, 0);
    if (index < children.length - 1) total += gap;
  });
  return total;
}
