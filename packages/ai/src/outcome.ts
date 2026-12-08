import type { FindingSeverity, ReviewFinding, StrictnessLevel } from "./types";

const severityRank: Record<FindingSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

function thresholdForStrictness(strictness: StrictnessLevel): FindingSeverity {
  if (strictness === "low") return "high";
  if (strictness === "high") return "low";
  return "medium";
}

/** Check-run conclusion from findings + org/repo strictness. */
export function outcomeFromFindings(
  findings: ReviewFinding[],
  strictness: StrictnessLevel,
): "success" | "failure" | "neutral" {
  if (!findings.length) return "success";
  const threshold = severityRank[thresholdForStrictness(strictness)];
  const failing = findings.some((f) => severityRank[f.severity] >= threshold);
  return failing ? "failure" : "success";
}
