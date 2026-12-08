import { describe, expect, it } from "vitest";
import { filterIgnoredFiles, pathMatchesAnyGlob } from "./globs";

describe("ignore path globs", () => {
  it("matches nested lockfiles and generated patterns", () => {
    expect(pathMatchesAnyGlob("apps/web/pnpm-lock.yaml", ["**/pnpm-lock.yaml"])).toBe(true);
    expect(pathMatchesAnyGlob("src/foo.generated.ts", ["**/*.generated.*"])).toBe(true);
    expect(pathMatchesAnyGlob("src/app.ts", ["**/pnpm-lock.yaml"])).toBe(false);
  });

  it("filters ignored files from a review file list", () => {
    const files = [
      { path: "src/index.ts", patch: "..." },
      { path: "pnpm-lock.yaml", patch: "..." },
      { path: "dist/out.js", patch: "..." },
    ];
    const kept = filterIgnoredFiles(files, ["**/pnpm-lock.yaml", "**/dist/**"]);
    expect(kept.map((f) => f.path)).toEqual(["src/index.ts"]);
  });
});
