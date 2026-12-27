import { describe, expect, it } from "vitest";
import { computeCityDeltas, summarizeCityDeltas } from "./deltas";
import { buildCityLayout } from "./treemap";
import type { CityFileMetric } from "./types";

const files: CityFileMetric[] = [
  {
    path: "apps/web/a.tsx",
    directory: "apps/web",
    language: "TypeScript",
    loc: 120,
    cyclomaticComplexity: 8,
    commits90d: 10,
    authorCount: 2,
    fanIn: 3,
    fanOut: 4,
    cycleId: null,
  },
  {
    path: "apps/web/b.tsx",
    directory: "apps/web",
    language: "TypeScript",
    loc: 40,
    cyclomaticComplexity: 3,
    commits90d: 2,
    authorCount: 1,
    fanIn: 1,
    fanOut: 1,
    cycleId: null,
  },
  {
    path: "packages/core/index.ts",
    directory: "packages/core",
    language: "TypeScript",
    loc: 200,
    cyclomaticComplexity: 15,
    commits90d: 22,
    authorCount: 4,
    fanIn: 8,
    fanOut: 2,
    cycleId: 1,
  },
];

describe("buildCityLayout", () => {
  it("creates extruded buildings for files and districts for folders", () => {
    const layout = buildCityLayout({
      files,
      heightBy: "loc",
      footprintBy: "loc",
      colorBy: "churn",
    });
    expect(layout.buildings).toHaveLength(3);
    expect(layout.districts.length).toBeGreaterThan(0);
    expect(layout.buildings.every((building) => building.height > 0)).toBe(true);
    expect(layout.buildings.every((building) => building.width > 0)).toBe(true);
  });
});

describe("city deltas", () => {
  it("summarizes growth and shrinkage between snapshots", () => {
    const next: CityFileMetric[] = [
      { ...files[0]!, loc: 150 },
      { ...files[2]!, loc: 160 },
      {
        path: "packages/new/util.ts",
        directory: "packages/new",
        language: "TypeScript",
        loc: 30,
        cyclomaticComplexity: 2,
        commits90d: 1,
        authorCount: 1,
        fanIn: 0,
        fanOut: 0,
        cycleId: null,
      },
    ];
    const deltas = computeCityDeltas(files, next);
    const summary = summarizeCityDeltas(deltas);
    expect(summary.added).toBe(1);
    expect(summary.removed).toBe(1);
    expect(summary.grown + summary.shrunk).toBeGreaterThan(0);
    expect(summary.netLoc).not.toBe(0);
  });
});
