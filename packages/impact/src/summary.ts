import type { BlastRadiusResult } from "./blast-radius";

/** Concise blast-radius paragraph for AI review context (no em dashes). */
export function formatImpactSummaryForReview(
  impact: Pick<
    BlastRadiusResult,
    "summary" | "hop1" | "hop2" | "affectedTests" | "newCycles" | "riskLevel" | "suggestedReviewers"
  >,
): string {
  const lines = [impact.summary];
  if (impact.hop1.length > 0) {
    const preview = impact.hop1.slice(0, 8).join(", ");
    const more = impact.hop1.length > 8 ? ` (+${impact.hop1.length - 8} more)` : "";
    lines.push(`Direct dependents: ${preview}${more}.`);
  }
  if (impact.newCycles.length > 0) {
    const cyclePreview = impact.newCycles[0]?.join(" -> ") ?? "";
    lines.push(`New cycle example: ${cyclePreview}.`);
  }
  if (impact.suggestedReviewers.length > 0) {
    const names = impact.suggestedReviewers
      .slice(0, 3)
      .map((r) => r.login)
      .join(", ");
    lines.push(`Suggested reviewers: ${names}.`);
  }
  return lines.join(" ");
}
