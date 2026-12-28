import { describe, expect, it } from "vitest";
import { MIN_BUG_CONFIDENCE } from "./constants";
import { gateBugFindings, isReproducibleFinding } from "./evidence";

const valid = {
  title: "Lost update on concurrent deposit",
  summary: "Two clients read then write balance without locking.",
  category: "race_condition" as const,
  language: "typescript" as const,
  severity: "high" as const,
  confidence: 88,
  filePath: "src/wallet.ts",
  startLine: 10,
  endLine: 22,
  ruleSource: "tests" as const,
  triggerTrace:
    "1) Client A reads balance 100. 2) Client B reads balance 100. 3) A writes 150. 4) B writes 120. Expected 170.",
  reproduction: "npx tla wallet.tla.ts",
  suggestedPatch: "Serialize writes with a compare-and-swap on version.",
  verifier: "gitzmo-graph-ai" as const,
};

describe("gateBugFindings", () => {
  it("accepts evidence-complete findings", () => {
    const result = gateBugFindings([valid]);
    expect(result.accepted).toHaveLength(1);
    expect(result.rejected).toHaveLength(0);
    expect(isReproducibleFinding(valid)).toBe(true);
  });

  it("rejects low confidence", () => {
    const result = gateBugFindings([{ ...valid, confidence: MIN_BUG_CONFIDENCE - 1 }]);
    expect(result.accepted).toHaveLength(0);
    expect(result.rejected[0]?.reasons.some((reason) => reason.includes("confidence"))).toBe(true);
  });

  it("rejects vague trigger traces", () => {
    const result = gateBugFindings([{ ...valid, triggerTrace: "maybe a style issue here" }]);
    expect(result.accepted).toHaveLength(0);
    expect(result.rejected[0]?.reasons.some((reason) => reason.includes("triggerTrace"))).toBe(
      true,
    );
  });

  it("rejects inverted line ranges and schema gaps", () => {
    const result = gateBugFindings([{ ...valid, endLine: 1, startLine: 9 }, { title: "x" }]);
    expect(result.accepted).toHaveLength(0);
    expect(result.rejected.length).toBeGreaterThanOrEqual(2);
  });
});
