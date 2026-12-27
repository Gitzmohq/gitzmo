import { describe, expect, it } from "vitest";
import { buildModularityGraph, filterModularityGraph } from "./graph";
import type { ModularityEdge, ModularityFileMetric } from "./types";

const files: ModularityFileMetric[] = [
  {
    path: "a.ts",
    directory: "",
    language: "TypeScript",
    loc: 40,
    cyclomaticComplexity: 4,
    commits90d: 2,
    authorCount: 1,
    fanIn: 1,
    fanOut: 1,
    cycleId: 1,
    clusterId: null,
  },
  {
    path: "b.ts",
    directory: "",
    language: "TypeScript",
    loc: 80,
    cyclomaticComplexity: 12,
    commits90d: 18,
    authorCount: 2,
    fanIn: 1,
    fanOut: 1,
    cycleId: 1,
    clusterId: null,
  },
  {
    path: "c.ts",
    directory: "lib",
    language: "JavaScript",
    loc: 20,
    cyclomaticComplexity: 2,
    commits90d: 1,
    authorCount: 1,
    fanIn: 0,
    fanOut: 0,
    cycleId: null,
    clusterId: null,
  },
];

const edges: ModularityEdge[] = [
  { sourcePath: "a.ts", targetPath: "b.ts" },
  { sourcePath: "b.ts", targetPath: "a.ts" },
];

describe("buildModularityGraph", () => {
  it("marks circular dependencies and communities", () => {
    const model = buildModularityGraph({ files, edges, colorBy: "community", sizeBy: "loc" });
    expect(model.cycleNodeCount).toBe(2);
    expect(model.nodes.find((node) => node.path === "a.ts")?.inCycle).toBe(true);
    expect(model.edges.some((edge) => edge.inCycle)).toBe(true);
    expect(model.communities.length).toBeGreaterThan(0);
  });

  it("filters by search with neighbor focus", () => {
    const model = buildModularityGraph({ files, edges });
    const filtered = filterModularityGraph(model, "a.ts");
    expect(filtered.visiblePaths.has("a.ts")).toBe(true);
    expect(filtered.visiblePaths.has("b.ts")).toBe(true);
    expect(filtered.visiblePaths.has("c.ts")).toBe(false);
    expect(filtered.focusPath).toBe("a.ts");
  });
});
