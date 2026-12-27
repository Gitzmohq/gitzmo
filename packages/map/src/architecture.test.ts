import { describe, expect, it } from "vitest";
import { buildArchitectureMermaid } from "./architecture";

describe("buildArchitectureMermaid", () => {
  it("aggregates file edges to folders and stays deterministic", () => {
    const edges = [
      { sourcePath: "packages/a/src/index.ts", targetPath: "packages/b/src/util.ts" },
      { sourcePath: "packages/a/src/foo.ts", targetPath: "packages/b/src/util.ts" },
      { sourcePath: "packages/c/src/main.ts", targetPath: "packages/a/src/index.ts" },
    ];
    const first = buildArchitectureMermaid({ edges });
    const second = buildArchitectureMermaid({ edges });
    expect(first).toBe(second);
    expect(first).toContain("flowchart TB");
    expect(first).toContain("packages_a");
    expect(first).toContain("packages_b");
    expect(first).toMatch(/packages_a.*-->.*packages_b/);
  });

  it("caps nodes by edge degree", () => {
    const edges: Array<{ sourcePath: string; targetPath: string }> = [];
    for (let i = 0; i < 50; i++) {
      edges.push({
        sourcePath: `mod${i}/file.ts`,
        targetPath: `hub/core.ts`,
      });
    }
    const diagram = buildArchitectureMermaid({ edges, maxNodes: 5 });
    const nodeLines = diagram.split("\n").filter((line) => line.includes('["'));
    expect(nodeLines.length).toBeLessThanOrEqual(5);
    expect(diagram).toContain("hub");
  });

  it("escapes unsafe label characters", () => {
    const diagram = buildArchitectureMermaid({
      edges: [{ sourcePath: 'weird"name/a.ts', targetPath: 'weird"name/b.ts' }],
    });
    expect(diagram).toContain('\\"');
  });
});
