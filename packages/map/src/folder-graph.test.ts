import { describe, expect, it } from "vitest";
import { aggregateFolderGraph } from "./folder-graph";

describe("aggregateFolderGraph", () => {
  const files = [
    { path: "src/a.ts", fanIn: 2, fanOut: 1, loc: 10 },
    { path: "src/b.ts", fanIn: 0, fanOut: 1, loc: 5 },
    { path: "lib/c.ts", fanIn: 1, fanOut: 0, loc: 20 },
  ];

  it("rolls up to top-level folders by default", () => {
    const { nodes, edges } = aggregateFolderGraph({
      files,
      edges: [
        { sourcePath: "src/a.ts", targetPath: "lib/c.ts" },
        { sourcePath: "src/b.ts", targetPath: "lib/c.ts" },
      ],
    });
    expect(nodes.map((n) => n.path).sort()).toEqual(["lib", "src"]);
    expect(edges).toHaveLength(1);
    expect(edges[0]?.source).toBe("src");
    expect(edges[0]?.target).toBe("lib");
    expect(edges[0]?.weight).toBe(2);
  });

  it("expands paths one level deeper", () => {
    const { nodes } = aggregateFolderGraph({
      files: [
        { path: "packages/map/src/index.ts", fanIn: 0, fanOut: 1 },
        { path: "packages/map/src/arch.ts", fanIn: 0, fanOut: 0 },
        { path: "packages/core/src/id.ts", fanIn: 1, fanOut: 0 },
      ],
      edges: [{ sourcePath: "packages/map/src/index.ts", targetPath: "packages/core/src/id.ts" }],
      expandPaths: ["packages/map"],
    });
    const paths = nodes.map((n) => n.path);
    expect(paths).toContain("packages/map/src");
    expect(paths).toContain("packages/core");
  });
});
