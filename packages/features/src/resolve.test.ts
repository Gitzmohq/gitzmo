import { describe, expect, it } from "vitest";
import { resolveFeatures } from "./resolve";

describe("resolveFeatures", () => {
  it("returns selected features in stable order", () => {
    const result = resolveFeatures(["timeline", "analytics"]);
    expect(result.enabled).toEqual(["timeline", "analytics"]);
    expect(result.autoIncluded).toEqual([]);
    expect(result.selected).toEqual(["timeline", "analytics"]);
  });

  it("deduplicates selections", () => {
    const result = resolveFeatures(["analytics", "analytics"]);
    expect(result.enabled).toEqual(["analytics"]);
    expect(result.selected).toEqual(["analytics"]);
  });

  it("auto-includes transitive dependencies", () => {
    const result = resolveFeatures(["map"]);
    expect(result.enabled).toEqual(["code-index", "map"]);
    expect(result.autoIncluded).toEqual(["code-index"]);
    expect(result.selected).toEqual(["map"]);
  });

  it("handles multiple dependents of the same dependency", () => {
    const result = resolveFeatures(["city", "modularity", "impact"]);
    expect(result.enabled[0]).toBe("code-index");
    expect(result.enabled).toEqual(
      expect.arrayContaining(["code-index", "city", "modularity", "impact"]),
    );
    expect(result.autoIncluded).toEqual(["code-index"]);
  });

  it("allows an empty selection", () => {
    const result = resolveFeatures([]);
    expect(result.enabled).toEqual([]);
    expect(result.autoIncluded).toEqual([]);
  });
});
