import { describe, expect, it } from "vitest";
import { parseGo, parsePython, parseRust } from "./languages";

describe("regex language parsers", () => {
  it("parses python imports", () => {
    const result = parsePython("import os\nfrom pathlib import Path\n\ndef foo():\n    pass\n");
    expect(result.imports.map((i) => i.specifier)).toEqual(
      expect.arrayContaining(["os", "pathlib"]),
    );
    expect(result.functionCount).toBe(1);
  });

  it("parses go imports and exported funcs", () => {
    const source = `package main
import (
  "fmt"
)
import "strings"
func Hello() {}
`;
    const result = parseGo(source);
    expect(result.imports.some((i) => i.specifier === "fmt")).toBe(true);
    expect(result.imports.some((i) => i.specifier === "strings")).toBe(true);
    expect(result.exports).toContain("Hello");
  });

  it("parses rust use and pub items", () => {
    const source = `use std::collections::HashMap;
pub fn run() {}
`;
    const result = parseRust(source);
    expect(result.imports[0]?.specifier).toContain("HashMap");
    expect(result.exports).toContain("run");
  });
});
