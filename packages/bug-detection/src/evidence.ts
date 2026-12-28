import { MIN_BUG_CONFIDENCE } from "./constants";
import { type BugFinding, bugFindingSchema } from "./schema";

export type EvidenceGateResult = {
  accepted: BugFinding[];
  rejected: Array<{ finding: unknown; reasons: string[] }>;
};

function hasConcreteTrace(trace: string): boolean {
  const trimmed = trace.trim();
  if (trimmed.length < 24) return false;
  // Reject vague style-nit language without a concrete trigger.
  const vague = /^(maybe|possibly|might|could|style|prefer|consider|nit|suggestion)\b/i.test(
    trimmed,
  );
  if (vague && !/\b(step|call|input|then|when|interleave|race|assert)\b/i.test(trimmed)) {
    return false;
  }
  return true;
}

/**
 * Evidence gate: every retained finding must have a concrete trigger_trace,
 * exact file_path + line range, rule_source, and confidence >= MIN_BUG_CONFIDENCE.
 */
export function gateBugFindings(rawFindings: unknown[]): EvidenceGateResult {
  const accepted: BugFinding[] = [];
  const rejected: Array<{ finding: unknown; reasons: string[] }> = [];

  for (const raw of rawFindings) {
    const parsed = bugFindingSchema.safeParse(raw);
    if (!parsed.success) {
      rejected.push({
        finding: raw,
        reasons: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
      });
      continue;
    }

    const finding = parsed.data;
    const reasons: string[] = [];

    if (finding.confidence < MIN_BUG_CONFIDENCE) {
      reasons.push(`confidence ${finding.confidence} below minimum ${MIN_BUG_CONFIDENCE}`);
    }
    if (!finding.filePath.trim()) {
      reasons.push("filePath is empty");
    }
    if (finding.endLine < finding.startLine) {
      reasons.push("endLine must be >= startLine");
    }
    if (!hasConcreteTrace(finding.triggerTrace)) {
      reasons.push("triggerTrace is missing a concrete, reproducible sequence");
    }
    if (!finding.ruleSource) {
      reasons.push("ruleSource is required");
    }
    if (!finding.reproduction.trim()) {
      reasons.push("reproduction is required");
    }

    if (reasons.length > 0) {
      rejected.push({ finding, reasons });
      continue;
    }

    accepted.push(finding);
  }

  return { accepted, rejected };
}

export function isReproducibleFinding(finding: BugFinding): boolean {
  return gateBugFindings([finding]).accepted.length === 1;
}
