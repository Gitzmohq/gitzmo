import { describe, expect, it } from "vitest";
import {
  buildOverviewCatalog,
  defaultOverviewLayout,
  parseWidgetsJson,
  resolveOverviewLayout,
} from "./overview-layout";

describe("overview layout", () => {
  const featureWidgets = [
    { id: "analytics-snapshot", label: "Analytics snapshot" },
    { id: "recently-shipped", label: "Recently shipped" },
  ];

  it("builds a polished default order with features before quick links", () => {
    const layout = defaultOverviewLayout(featureWidgets);
    expect(layout.map((item) => item.id)).toEqual([
      "needs-attention",
      "recent-ai-reviews",
      "ci-health",
      "analytics-snapshot",
      "recently-shipped",
      "quick-links",
    ]);
    expect(layout.every((item) => item.visible)).toBe(true);
  });

  it("drops disabled feature widgets and keeps core order", () => {
    const catalog = buildOverviewCatalog([]);
    const saved = [
      { id: "quick-links", visible: true },
      { id: "analytics-snapshot", visible: true },
      { id: "needs-attention", visible: false },
      { id: "recent-ai-reviews", visible: true },
      { id: "ci-health", visible: true },
    ];
    const resolved = resolveOverviewLayout(saved, catalog);
    expect(resolved.map((item) => item.id)).toEqual([
      "quick-links",
      "needs-attention",
      "recent-ai-reviews",
      "ci-health",
    ]);
    expect(resolved.find((item) => item.id === "needs-attention")?.visible).toBe(false);
    expect(resolved.some((item) => item.id === "analytics-snapshot")).toBe(false);
  });

  it("appends newly available feature widgets with default visibility", () => {
    const catalog = buildOverviewCatalog(featureWidgets);
    const saved = [
      { id: "needs-attention", visible: true },
      { id: "recent-ai-reviews", visible: true },
      { id: "ci-health", visible: true },
      { id: "quick-links", visible: false },
    ];
    const resolved = resolveOverviewLayout(saved, catalog);
    expect(resolved.map((item) => item.id)).toEqual([
      "needs-attention",
      "recent-ai-reviews",
      "ci-health",
      "quick-links",
      "analytics-snapshot",
      "recently-shipped",
    ]);
    expect(resolved.find((item) => item.id === "analytics-snapshot")?.visible).toBe(true);
    expect(resolved.find((item) => item.id === "quick-links")?.visible).toBe(false);
  });

  it("parses widgets json safely", () => {
    expect(parseWidgetsJson('[{"id":"ci-health","visible":false}]')).toEqual([
      { id: "ci-health", visible: false },
    ]);
    expect(parseWidgetsJson("not-json")).toBeNull();
    expect(parseWidgetsJson("[]")).toEqual([]);
  });
});
