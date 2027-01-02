import {
  clampOverviewRowSpan,
  OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
  OVERVIEW_MAX_ROW_SPAN,
} from "./overview-masonry";

/** Column span for the Overview 3-column grid. */
export type OverviewColSpan = 1 | 2 | 3;

/** Core Overview widgets always available, even with `--none`. */
export const CORE_OVERVIEW_WIDGETS = [
  { id: "pr-activity", label: "PR and review activity" },
  { id: "ai-verdicts", label: "AI review verdicts" },
  { id: "needs-attention", label: "Needs attention" },
  { id: "recent-ai-reviews", label: "Recent AI reviews" },
  { id: "ci-trend", label: "CI check health trend" },
  { id: "ci-health", label: "CI health" },
  { id: "top-repos", label: "Top active repositories" },
  { id: "findings-severity", label: "Findings by severity" },
  { id: "author-activity", label: "Contributor activity" },
  { id: "quick-links", label: "Quick links" },
] as const;

export type CoreOverviewWidgetId = (typeof CORE_OVERVIEW_WIDGETS)[number]["id"];

export type OverviewWidgetId = CoreOverviewWidgetId | string;

export type OverviewWidgetPreference = {
  id: OverviewWidgetId;
  visible: boolean;
  colSpan: OverviewColSpan;
  /**
   * Explicit masonry row span. `null` means auto-size to content.
   * Older saved layouts omit this field; treat missing as auto.
   */
  rowSpan: number | null;
};

export type OverviewWidgetCatalogItem = {
  id: OverviewWidgetId;
  label: string;
  /** Optional feature contribution vs always-on core widget. */
  source: "core" | "feature";
};

const DEFAULT_SPANS: Record<string, OverviewColSpan> = {
  "pr-activity": 2,
  "ai-verdicts": 1,
  "needs-attention": 2,
  "recent-ai-reviews": 1,
  "ci-trend": 2,
  "ci-health": 1,
  "top-repos": 2,
  "findings-severity": 1,
  "author-activity": 2,
  "quick-links": 3,
  "analytics-snapshot": 2,
  "recently-shipped": 1,
  "code-health-snapshot": 1,
  "bugs-snapshot": 2,
};

export function defaultColSpan(id: string): OverviewColSpan {
  return DEFAULT_SPANS[id] ?? 1;
}

/**
 * Floor for manual height resize only. Auto-height tiles use measured content
 * with no extra padding rows, so this must not inflate the default layout.
 */
export function defaultMinRowSpan(_id: string): number {
  return OVERVIEW_ABSOLUTE_MIN_ROW_SPAN;
}

export function normalizeColSpan(value: unknown): OverviewColSpan {
  if (value === 2 || value === "2") return 2;
  if (value === 3 || value === "3") return 3;
  return 1;
}

/**
 * Parse a saved row span. Missing / null / invalid values mean auto height.
 * Present numbers are clamped into the allowed masonry range.
 */
export function normalizeRowSpan(value: unknown): number | null {
  if (value == null || value === "" || value === "auto") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  return clampOverviewRowSpan(numeric, OVERVIEW_ABSOLUTE_MIN_ROW_SPAN, OVERVIEW_MAX_ROW_SPAN);
}

function preference(
  id: string,
  visible: boolean,
  colSpan: OverviewColSpan,
  rowSpan: number | null = null,
): OverviewWidgetPreference {
  return { id, visible, colSpan, rowSpan };
}

export function defaultOverviewLayout(
  featureWidgets: ReadonlyArray<{ id: string; label: string }>,
): OverviewWidgetPreference[] {
  const core = CORE_OVERVIEW_WIDGETS.map((widget) =>
    preference(widget.id, true, defaultColSpan(widget.id), null),
  );
  const features = featureWidgets.map((widget) =>
    preference(widget.id, true, defaultColSpan(widget.id), null),
  );
  // Keep Quick links last; insert feature widgets before it.
  const withoutQuick = core.filter((widget) => widget.id !== "quick-links");
  const quick = core.find((widget) => widget.id === "quick-links");
  return [...withoutQuick, ...features, ...(quick ? [quick] : [])];
}

/**
 * Merge a saved layout with the currently available catalog.
 * Drops unknown / disabled feature ids, appends new widgets with defaults.
 * Missing `rowSpan` on older saves migrates to auto (`null`).
 */
export function resolveOverviewLayout(
  saved: OverviewWidgetPreference[] | null | undefined,
  catalog: readonly OverviewWidgetCatalogItem[],
): OverviewWidgetPreference[] {
  const catalogIds = new Set(catalog.map((item) => item.id));
  const defaults = new Map(
    defaultOverviewLayout(
      catalog
        .filter((item) => item.source === "feature")
        .map((item) => ({ id: item.id, label: item.label })),
    ).map((item) => [item.id, item]),
  );

  if (!saved || saved.length === 0) {
    return catalog.map((item) => {
      const fallback = defaults.get(item.id);
      return preference(
        item.id,
        fallback?.visible ?? true,
        fallback?.colSpan ?? defaultColSpan(item.id),
        fallback?.rowSpan ?? null,
      );
    });
  }

  const seen = new Set<string>();
  const ordered: OverviewWidgetPreference[] = [];

  for (const entry of saved) {
    if (!catalogIds.has(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    ordered.push(
      preference(
        entry.id,
        entry.visible !== false,
        normalizeColSpan(entry.colSpan ?? defaults.get(entry.id)?.colSpan),
        normalizeRowSpan(entry.rowSpan),
      ),
    );
  }

  for (const item of catalog) {
    if (seen.has(item.id)) continue;
    const fallback = defaults.get(item.id);
    ordered.push(
      preference(
        item.id,
        fallback?.visible ?? true,
        fallback?.colSpan ?? defaultColSpan(item.id),
        fallback?.rowSpan ?? null,
      ),
    );
  }

  return ordered;
}

export function parseWidgetsJson(
  raw: string | null | undefined,
): OverviewWidgetPreference[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const items: OverviewWidgetPreference[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const record = entry as Record<string, unknown>;
      if (typeof record.id !== "string" || !record.id) continue;
      items.push(
        preference(
          record.id,
          record.visible !== false,
          normalizeColSpan(record.colSpan),
          // Graceful migration: older layouts have no rowSpan → auto height.
          normalizeRowSpan(record.rowSpan),
        ),
      );
    }
    return items;
  } catch {
    return null;
  }
}

export function buildOverviewCatalog(
  featureWidgets: ReadonlyArray<{ id: string; label: string }>,
): OverviewWidgetCatalogItem[] {
  return [
    ...CORE_OVERVIEW_WIDGETS.map((widget) => ({
      id: widget.id,
      label: widget.label,
      source: "core" as const,
    })),
    ...featureWidgets.map((widget) => ({
      id: widget.id,
      label: widget.label,
      source: "feature" as const,
    })),
  ];
}

export function reorderOverviewLayout(
  layout: OverviewWidgetPreference[],
  fromId: string,
  toId: string,
): OverviewWidgetPreference[] {
  if (fromId === toId) return layout;
  const fromIndex = layout.findIndex((item) => item.id === fromId);
  const toIndex = layout.findIndex((item) => item.id === toId);
  if (fromIndex < 0 || toIndex < 0) return layout;
  const next = [...layout];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function moveOverviewWidget(
  layout: OverviewWidgetPreference[],
  id: string,
  delta: number,
): OverviewWidgetPreference[] {
  const index = layout.findIndex((item) => item.id === id);
  if (index < 0) return layout;
  const nextIndex = index + delta;
  if (nextIndex < 0 || nextIndex >= layout.length) return layout;
  const next = [...layout];
  const [moved] = next.splice(index, 1);
  next.splice(nextIndex, 0, moved);
  return next;
}

export function setOverviewWidgetSpan(
  layout: OverviewWidgetPreference[],
  id: string,
  colSpan: OverviewColSpan,
): OverviewWidgetPreference[] {
  return layout.map((item) => (item.id === id ? { ...item, colSpan } : item));
}

export function setOverviewWidgetRowSpan(
  layout: OverviewWidgetPreference[],
  id: string,
  rowSpan: number | null,
): OverviewWidgetPreference[] {
  const nextSpan = rowSpan == null ? null : normalizeRowSpan(rowSpan);
  return layout.map((item) => (item.id === id ? { ...item, rowSpan: nextSpan } : item));
}

/** Apply a corner resize in one layout write so width and height both persist. */
export function setOverviewWidgetSize(
  layout: OverviewWidgetPreference[],
  id: string,
  size: { colSpan: OverviewColSpan; rowSpan: number | null },
): OverviewWidgetPreference[] {
  const colSpan = normalizeColSpan(size.colSpan);
  const rowSpan = size.rowSpan == null ? null : normalizeRowSpan(size.rowSpan);
  return layout.map((item) => (item.id === id ? { ...item, colSpan, rowSpan } : item));
}
