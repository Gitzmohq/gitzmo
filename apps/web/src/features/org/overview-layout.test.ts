import { describe, expect, it } from "vitest";
import {
  buildOverviewCatalog,
  defaultOverviewLayout,
  normalizeColSpan,
  parseWidgetsJson,
  reorderOverviewLayout,
  resolveOverviewLayout,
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
    expect(layout.find((item) => item.id === "pr-activity")?.colSpan).toBe(2);
    expect(layout.find((item) => item.id === "ai-verdicts")?.colSpan).toBe(1);
    expect(layout.find((item) => item.id === "quick-links")?.colSpan).toBe(3);
  });

  it("drops disabled feature widgets and keeps core order", () => {
    const catalog = buildOverviewCatalog([]);
    const saved = [
      { id: "quick-links", visible: true, colSpan: 3 as const },
      { id: "analytics-snapshot", visible: true, colSpan: 2 as const },
      { id: "needs-attention", visible: false, colSpan: 2 as const },
      { id: "recent-ai-reviews", visible: true, colSpan: 1 as const },
      { id: "ci-health", visible: true, colSpan: 1 as const },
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
      { id: "needs-attention", visible: true, colSpan: 2 as const },
      { id: "recent-ai-reviews", visible: true, colSpan: 1 as const },
      { id: "ci-health", visible: true, colSpan: 1 as const },
      { id: "quick-links", visible: false, colSpan: 3 as const },
    ];
    const resolved = resolveOverviewLayout(saved, catalog);
    expect(resolved.map((item) => item.id)).toContain("analytics-snapshot");
    expect(resolved.map((item) => item.id)).toContain("recently-shipped");
    expect(resolved.map((item) => item.id)).toContain("pr-activity");
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.visible).toBe(true);
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.colSpan).toBe(2);
    expect(resolved.find((item) => item.id === "quick-links")?.visible).toBe(false);
  });

  it("defaults Bugs overview widget to a 2-column span", () => {
    const layout = defaultOverviewLayout([{ id: "bugs-snapshot", label: "Bugs" }]);
    expect(layout.find((item) => item.id === "bugs-snapshot")?.colSpan).toBe(2);
  });

  it("parses widgets json with optional colSpan safely", () => {
    expect(parseWidgetsJson('[{"id":"ci-health","visible":false}]')).toEqual([
      { id: "ci-health", visible: false, colSpan: 1 },
    ]);
    expect(parseWidgetsJson('[{"id":"pr-activity","visible":true,"colSpan":2}]')).toEqual([
      { id: "pr-activity", visible: true, colSpan: 2 },
    ]);
    expect(parseWidgetsJson("not-json")).toBeNull();
    expect(parseWidgetsJson("[]")).toEqual([]);
  });

  it("normalizes spans and supports reorder helpers", () => {
    expect(normalizeColSpan(3)).toBe(3);
    expect(normalizeColSpan("2")).toBe(2);
    expect(normalizeColSpan(99)).toBe(1);

    const layout = defaultOverviewLayout([]);
    const reordered = reorderOverviewLayout(layout, "quick-links", "pr-activity");
    expect(reordered[0]?.id).toBe("quick-links");

    const resized = setOverviewWidgetSpan(layout, "ai-verdicts", 3);
    expect(resized.find((item) => item.id === "ai-verdicts")?.colSpan).toBe(3);
  });
});
