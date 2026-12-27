/** Core Overview widgets always available, even with `--none`. */
export const CORE_OVERVIEW_WIDGETS = [
  { id: "needs-attention", label: "Needs attention" },
  { id: "recent-ai-reviews", label: "Recent AI reviews" },
  { id: "ci-health", label: "CI health" },
  { id: "quick-links", label: "Quick links" },
] as const;

export type CoreOverviewWidgetId = (typeof CORE_OVERVIEW_WIDGETS)[number]["id"];

export type OverviewWidgetId = CoreOverviewWidgetId | string;

export type OverviewWidgetPreference = {
  id: OverviewWidgetId;
  visible: boolean;
};

export type OverviewWidgetCatalogItem = {
  id: OverviewWidgetId;
  label: string;
  /** Optional feature contribution vs always-on core widget. */
  source: "core" | "feature";
};

export function defaultOverviewLayout(
  featureWidgets: ReadonlyArray<{ id: string; label: string }>,
): OverviewWidgetPreference[] {
  const core = CORE_OVERVIEW_WIDGETS.map((widget) => ({
    id: widget.id,
    visible: true,
  }));
  const features = featureWidgets.map((widget) => ({
    id: widget.id,
    visible: true,
  }));
  // Keep Quick links last; insert feature widgets before it.
  const withoutQuick = core.filter((widget) => widget.id !== "quick-links");
  const quick = core.find((widget) => widget.id === "quick-links");
  return [...withoutQuick, ...features, ...(quick ? [quick] : [])];
}

/**
 * Merge a saved layout with the currently available catalog.
 * Drops unknown / disabled feature ids, appends new widgets with defaults.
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
    ).map((item) => [item.id, item.visible]),
  );

  if (!saved || saved.length === 0) {
    return catalog.map((item) => ({
      id: item.id,
      visible: defaults.get(item.id) ?? true,
    }));
  }

  const seen = new Set<string>();
  const ordered: OverviewWidgetPreference[] = [];

  for (const entry of saved) {
    if (!catalogIds.has(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    ordered.push({ id: entry.id, visible: entry.visible !== false });
  }

  for (const item of catalog) {
    if (seen.has(item.id)) continue;
    ordered.push({ id: item.id, visible: defaults.get(item.id) ?? true });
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
      items.push({ id: record.id, visible: record.visible !== false });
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
