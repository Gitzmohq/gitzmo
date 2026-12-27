import { describe, expect, it } from "vitest";
import { buildGraph, findCyclesTarjan } from "./metrics";

describe("findCyclesTarjan", () => {
  it("detects a simple cycle but not a diamond", () => {
    const diamond = buildGraph(
      [
        { source: "a", target: "b", typeOnly: false },
        { source: "b", target: "c", typeOnly: false },
        { source: "a", target: "c", typeOnly: false },
      ],
      { includeTypeOnly: false },
    );
    expect(findCyclesTarjan(diamond)).toHaveLength(0);

    const cycle = buildGraph(
      [
        { source: "a", target: "b", typeOnly: false },
        { source: "b", target: "c", typeOnly: false },
        { source: "c", target: "a", typeOnly: false },
      ],
      { includeTypeOnly: false },
    );
    const groups = findCyclesTarjan(cycle);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.sort()).toEqual(["a", "b", "c"]);
  });

  it("excludes type-only edges from runtime cycles when graph is built without them", () => {
    const edges = [
      { source: "a", target: "b", typeOnly: true },
      { source: "b", target: "a", typeOnly: false },
    ];
    const graph = buildGraph(edges, { includeTypeOnly: false });
    expect(findCyclesTarjan(graph)).toHaveLength(0);
  });
});
