import { createLanguageModel, type OrgAiCredentials } from "@gitzmo/ai";
import { generateObject } from "ai";
import { MAX_BUGS_PER_SCAN } from "./constants";
import { type EvidenceGateResult, gateBugFindings } from "./evidence";
import {
  type BugScanPromptInput,
  buildBugScanSystemPrompt,
  buildBugScanUserPrompt,
} from "./prompt";
import { aiBugScanSchema, type BugFinding } from "./schema";

export type DetectBugsInput = BugScanPromptInput & {
  credentials: OrgAiCredentials;
};

export type DetectBugsResult = {
  findings: BugFinding[];
  rejected: EvidenceGateResult["rejected"];
  notes: string | null;
  inputTokens: number;
  outputTokens: number;
};

export async function detectBugsWithAi(input: DetectBugsInput): Promise<DetectBugsResult> {
  const model = createLanguageModel(input.credentials);
  const { object, usage } = await generateObject({
    model,
    schema: aiBugScanSchema,
    system: buildBugScanSystemPrompt(),
    prompt: buildBugScanUserPrompt(input),
  });

  const gated = gateBugFindings(
    object.findings.map((finding) => ({
      ...finding,
      verifier: "gitzmo-graph-ai" as const,
    })),
  );

  return {
    findings: gated.accepted.slice(0, MAX_BUGS_PER_SCAN),
    rejected: gated.rejected,
    notes: object.notes?.trim() || null,
    inputTokens: usage?.inputTokens ?? 0,
    outputTokens: usage?.outputTokens ?? 0,
  };
}
