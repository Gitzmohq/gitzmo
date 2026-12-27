export type HealthGrade = "A" | "B" | "C" | "D" | "F";

export type HealthComponents = {
  cyclePenalty: number;
  instabilityPenalty: number;
  hotspotPenalty: number;
  unresolvedPenalty: number;
  rawScore: number;
};

export type HealthResult = {
  score: number;
  grade: HealthGrade;
  components: HealthComponents;
};

/**
 * Computes a 0-100 health score from four penalties subtracted from 100.
 * Each penalty is capped so no single signal dominates unfairly.
 *
 * cyclePenalty: min(30, cycleCount * 5)
 * instabilityPenalty: min(25, avgInstability * 50) where avgInstability is 0-1
 * hotspotPenalty: min(25, hotspotCount * 2)
 * unresolvedPenalty: min(20, unresolvedRatio * 40) where unresolvedRatio is 0-1
 *
 * Grade thresholds: A >= 90, B >= 80, C >= 70, D >= 60, else F.
 */
export function computeHealthGrade(input: {
  cycleCount: number;
  avgInstability: number;
  hotspotCount: number;
  unresolvedRatio: number;
}): HealthResult {
  const cyclePenalty = Math.min(30, Math.max(0, input.cycleCount) * 5);
  const instabilityPenalty = Math.min(25, Math.max(0, input.avgInstability) * 50);
  const hotspotPenalty = Math.min(25, Math.max(0, input.hotspotCount) * 2);
  const unresolvedPenalty = Math.min(20, Math.max(0, input.unresolvedRatio) * 40);

  const rawScore = 100 - cyclePenalty - instabilityPenalty - hotspotPenalty - unresolvedPenalty;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  const components: HealthComponents = {
    cyclePenalty,
    instabilityPenalty,
    hotspotPenalty,
    unresolvedPenalty,
    rawScore,
  };

  let grade: HealthGrade = "F";
  if (score >= 90) grade = "A";
  else if (score >= 80) grade = "B";
  else if (score >= 70) grade = "C";
  else if (score >= 60) grade = "D";

  return { score, grade, components };
}
