import { describe, expect, it } from "vitest";
import {
  buildOverviewCatalog,
  defaultMinRowSpan,
  defaultOverviewLayout,
  normalizeColSpan,
  normalizeRowSpan,
  parseWidgetsJson,
  reorderOverviewLayout,
  resolveOverviewLayout,
  setOverviewWidgetRowSpan,
  setOverviewWidgetSize,
  setOverviewWidgetSpan,
} from "./overview-layout";

describe("overview layout", () => {
  const featureWidgets = [
    { id: "analytics-snapshot", label: "Analytics snapshot" },
    { id: "recently-shipped", label: "Recently shipped" },
  ];

  it("builds a polished default order with spans and features before quick links", () => {
    const layout = defaultOverviewLayout(featureWidgets);
    expect(layout.map((item) => item.id)).toEqual([
      "pr-activity",
      "ai-verdicts",
      "needs-attention",
      "recent-ai-reviews",
      "ci-trend",
      "ci-health",
      "top-repos",
      "findings-severity",
      "author-activity",
      "analytics-snapshot",
      "recently-shipped",
      "quick-links",
    ]);
    expect(layout.every((item) => item.visible)).toBe(true);
    expect(layout.every((item) => item.rowSpan === null)).toBe(true);
    expect(layout.find((item) => item.id === "pr-activity")?.colSpan).toBe(2);
    expect(layout.find((item) => item.id === "ai-verdicts")?.colSpan).toBe(1);
    expect(layout.find((item) => item.id === "quick-links")?.colSpan).toBe(3);
  });

  it("drops disabled feature widgets and keeps core order", () => {
    const catalog = buildOverviewCatalog([]);
    const saved = [
      { id: "quick-links", visible: true, colSpan: 3 as const, rowSpan: null },
      { id: "analytics-snapshot", visible: true, colSpan: 2 as const, rowSpan: null },
      { id: "needs-attention", visible: false, colSpan: 2 as const, rowSpan: null },
      { id: "recent-ai-reviews", visible: true, colSpan: 1 as const, rowSpan: null },
      { id: "ci-health", visible: true, colSpan: 1 as const, rowSpan: null },
    ];
    const resolved = resolveOverviewLayout(saved, catalog);
    expect(resolved.map((item) => item.id).slice(0, 5)).toEqual([
      "quick-links",
      "needs-attention",
      "recent-ai-reviews",
      "ci-health",
      "pr-activity",
    ]);
    expect(resolved.find((item) => item.id === "needs-attention")?.visible).toBe(false);
    expect(resolved.some((item) => item.id === "analytics-snapshot")).toBe(false);
    expect(resolved.find((item) => item.id === "pr-activity")?.colSpan).toBe(2);
  });

  it("appends newly available feature widgets with default visibility and spans", () => {
    const catalog = buildOverviewCatalog(featureWidgets);
    const saved = [
      { id: "needs-attention", visible: true, colSpan: 2 as const, rowSpan: null },
      { id: "recent-ai-reviews", visible: true, colSpan: 1 as const, rowSpan: null },
      { id: "ci-health", visible: true, colSpan: 1 as const, rowSpan: null },
      { id: "quick-links", visible: false, colSpan: 3 as const, rowSpan: null },
    ];
    const resolved = resolveOverviewLayout(saved, catalog);
    expect(resolved.map((item) => item.id)).toContain("analytics-snapshot");
    expect(resolved.map((item) => item.id)).toContain("recently-shipped");
    expect(resolved.map((item) => item.id)).toContain("pr-activity");
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.visible).toBe(true);
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.colSpan).toBe(2);
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.rowSpan).toBeNull();
    expect(resolved.find((item) => item.id === "quick-links")?.visible).toBe(false);
  });

  it("defaults Bugs overview widget to a 2-column span", () => {
    const layout = defaultOverviewLayout([{ id: "bugs-snapshot", label: "Bugs" }]);
    expect(layout.find((item) => item.id === "bugs-snapshot")?.colSpan).toBe(2);
  });

  it("parses widgets json with optional colSpan and migrates missing rowSpan to auto", () => {
    expect(parseWidgetsJson('[{"id":"ci-health","visible":false}]')).toEqual([
      { id: "ci-health", visible: false, colSpan: 1, rowSpan: null },
    ]);
    expect(parseWidgetsJson('[{"id":"pr-activity","visible":true,"colSpan":2}]')).toEqual([
      { id: "pr-activity", visible: true, colSpan: 2, rowSpan: null },
    ]);
    expect(
      parseWidgetsJson('[{"id":"analytics-snapshot","visible":true,"colSpan":2,"rowSpan":24}]'),
    ).toEqual([{ id: "analytics-snapshot", visible: true, colSpan: 2, rowSpan: 24 }]);
    expect(parseWidgetsJson("not-json")).toBeNull();
    expect(parseWidgetsJson("[]")).toEqual([]);
  });

  it("preserves saved rowSpan through resolve and clamps invalid values", () => {
    const catalog = buildOverviewCatalog(featureWidgets);
    const saved = [
      { id: "analytics-snapshot", visible: true, colSpan: 2 as const, rowSpan: 30 },
      { id: "pr-activity", visible: true, colSpan: 2 as const, rowSpan: 2 },
    ];
    const resolved = resolveOverviewLayout(saved, catalog);
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.rowSpan).toBe(30);
    // Below absolute min clamps up.
    expect(resolved.find((item) => item.id === "pr-activity")?.rowSpan).toBe(normalizeRowSpan(2));
    expect(normalizeRowSpan(undefined)).toBeNull();
    expect(normalizeRowSpan(null)).toBeNull();
    expect(normalizeRowSpan("auto")).toBeNull();
    expect(normalizeRowSpan(12)).toBe(12);
  });

  it("uses a shared absolute floor for manual resize, not inflated auto padding", () => {
    expect(defaultMinRowSpan("analytics-snapshot")).toBe(6);
    expect(defaultMinRowSpan("bugs-snapshot")).toBe(6);
    expect(defaultMinRowSpan("code-health-snapshot")).toBe(6);
    expect(defaultMinRowSpan("findings-severity")).toBe(6);
    expect(defaultMinRowSpan("unknown-widget")).toBe(6);
  });

  it("normalizes spans and supports reorder and height helpers", () => {
    expect(normalizeColSpan(3)).toBe(3);
    expect(normalizeColSpan("2")).toBe(2);
    expect(normalizeColSpan(99)).toBe(1);

    const layout = defaultOverviewLayout([]);
    const reordered = reorderOverviewLayout(layout, "quick-links", "pr-activity");
    expect(reordered[0]?.id).toBe("quick-links");

    const resized = setOverviewWidgetSpan(layout, "ai-verdicts", 3);
    expect(resized.find((item) => item.id === "ai-verdicts")?.colSpan).toBe(3);

    const taller = setOverviewWidgetRowSpan(layout, "ai-verdicts", 28);
    expect(taller.find((item) => item.id === "ai-verdicts")?.rowSpan).toBe(28);

    const auto = setOverviewWidgetRowSpan(taller, "ai-verdicts", null);
    expect(auto.find((item) => item.id === "ai-verdicts")?.rowSpan).toBeNull();
  });

  it("persists both width and height from a corner resize in one update", () => {
    const layout = defaultOverviewLayout([]);
    const widget = layout.find((item) => item.id === "ai-verdicts");
    expect(widget?.colSpan).toBe(1);
    expect(widget?.rowSpan).toBeNull();

    // Sequential writes from the same snapshot lose the first change.
    const staleRow = setOverviewWidgetRowSpan(layout, "ai-verdicts", 24);
    const staleCorner = setOverviewWidgetSpan(layout, "ai-verdicts", 3);
    expect(staleCorner.find((item) => item.id === "ai-verdicts")?.rowSpan).toBeNull();
    expect(staleRow.find((item) => item.id === "ai-verdicts")?.colSpan).toBe(1);

    const resized = setOverviewWidgetSize(layout, "ai-verdicts", { colSpan: 3, rowSpan: 24 });
    const next = resized.find((item) => item.id === "ai-verdicts");
    expect(next?.colSpan).toBe(3);
    expect(next?.rowSpan).toBe(24);
    expect(resized.find((item) => item.id === "pr-activity")?.colSpan).toBe(2);
  });
});
