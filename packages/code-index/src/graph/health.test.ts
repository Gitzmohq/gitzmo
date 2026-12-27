import { describe, expect, it } from "vitest";
import { computeHealthGrade } from "./health";

describe("computeHealthGrade", () => {
  it("assigns grade boundaries", () => {
    expect(
      computeHealthGrade({
        cycleCount: 0,
        avgInstability: 0,
        hotspotCount: 0,
        unresolvedRatio: 0,
      }).grade,
    ).toBe("A");

    expect(
      computeHealthGrade({
        cycleCount: 1,
        avgInstability: 0.1,
        hotspotCount: 2,
        unresolvedRatio: 0.05,
      }).score,
    ).toBeGreaterThanOrEqual(80);

    expect(
      computeHealthGrade({
        cycleCount: 10,
        avgInstability: 1,
        hotspotCount: 20,
        unresolvedRatio: 1,
      }).grade,
    ).toBe("F");
  });
});
