/** Pixel height of each implicit CSS grid row used for masonry packing. */
export const OVERVIEW_MASONRY_ROW_UNIT_PX = 8;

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

/** Measure a widget cell's content box for masonry row spanning. */
export function measureOverviewWidgetCellHeight(cell: HTMLElement): number {
  // Prefer scrollHeight: getBoundingClientRect collapses to the current CSS
  // grid row (8px) before the packer assigns a real span, which starves tiles.
  const styles = window.getComputedStyle(cell);
  const padding =
    (Number.parseFloat(styles.paddingTop) || 0) + (Number.parseFloat(styles.paddingBottom) || 0);
  const innerGap = Number.parseFloat(styles.rowGap || styles.gap || "0") || 0;
  const children = Array.from(cell.children) as HTMLElement[];
  if (children.length === 0) {
    return Math.max(cell.scrollHeight, 1);
  }
  let content = 0;
  children.forEach((child, index) => {
    content += Math.max(child.scrollHeight, child.offsetHeight, 0);
    if (index < children.length - 1) content += innerGap;
  });
  return Math.max(content + padding, cell.scrollHeight, 1);
}
