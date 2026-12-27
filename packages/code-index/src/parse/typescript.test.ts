import { describe, expect, it } from "vitest";
import { parseTypeScriptLike } from "./typescript";

describe("parseTypeScriptLike", () => {
  it("extracts imports exports and type-only", () => {
    const source = `
import foo from "./foo";
import type { Bar } from "./types";
export { baz } from "./baz";
export const x = 1;
const y = require("./legacy");
const z = await import("./dyn");
`;
    const result = parseTypeScriptLike(source, "ts", "sample.ts");
    expect(result.exports).toContain("x");
    expect(result.imports.some((i) => i.specifier === "./foo" && !i.typeOnly)).toBe(true);
    expect(result.imports.some((i) => i.specifier === "./types" && i.typeOnly)).toBe(true);
    expect(result.imports.some((i) => i.kind === "require" && i.specifier === "./legacy")).toBe(
      true,
    );
    expect(result.imports.some((i) => i.kind === "dynamic")).toBe(true);
    expect(result.loc).toBeGreaterThan(0);
  });

  it("counts functions and cyclomatic complexity", () => {
    const source = `
export function a() {}
const b = () => {};
class C {
  m() {}
}
function d() {
  if (a) return 1;
  for (let i = 0; i < 1; i++) {}
  return x && y || z ?? q;
}
`;
    const result = parseTypeScriptLike(source, "ts", "complex.ts");
    expect(result.functionCount).toBeGreaterThanOrEqual(4);
    expect(result.cyclomaticComplexity).toBeGreaterThan(1);
  });
});
