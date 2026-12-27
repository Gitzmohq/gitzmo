import { describe, expect, it } from "vitest";
import { resolveImports } from "./resolve";
import type { FileAnalysis } from "./types";

function file(imports: FileAnalysis["imports"]): FileAnalysis {
  return {
    language: "ts",
    imports,
    exports: [],
    loc: 1,
    functionCount: 0,
    cyclomaticComplexity: 1,
  };
}

describe("resolveImports", () => {
  it("resolves relative imports with extension and index files", () => {
    const files = new Map<string, FileAnalysis>([
      ["src/a.ts", file([{ specifier: "./b", kind: "import" }])],
      ["src/b/index.ts", file([])],
    ]);
    const allPaths = new Set(files.keys());
    const edges = resolveImports(files, allPaths);
    expect(edges).toEqual([
      expect.objectContaining({
        sourcePath: "src/a.ts",
        targetPath: "src/b/index.ts",
        resolution: "resolved",
      }),
    ]);
  });

  it("marks package imports as external", () => {
    const files = new Map<string, FileAnalysis>([
      ["src/a.ts", file([{ specifier: "react", kind: "import" }])],
    ]);
    const edges = resolveImports(files, new Set(["src/a.ts"]));
    expect(edges[0]).toMatchObject({
      externalName: "react",
      resolution: "external",
    });
  });
});
