import { generateObject } from "ai";
import { z } from "zod";
import { chunkDiffFiles, formatDiffChunk } from "./chunk";
import { outcomeFromFindings } from "./outcome";
import { createLanguageModel } from "./providers";
import {
  type AiPort,
  type OrgAiCredentials,
  type ReviewDiffInput,
  type ReviewDiffResult,
  type ReviewFinding,
  reviewDiffInputSchema,
  reviewFindingSchema,
} from "./types";

const chunkResultSchema = z.object({
  summary: z.string(),
  findings: z.array(reviewFindingSchema),
});

function buildSystemPrompt(strictness: string) {
  return [
    "You are Gitzmo, a careful code review assistant for GitHub pull requests.",
    "Review only the provided unified diffs. Do not invent files or lines that are not in the diff.",
    "Focus on bugs, security issues, broken contracts, and clear maintainability problems.",
    `Strictness level: ${strictness}. At higher strictness, include more medium/low findings; at low, only serious issues.`,
    "Ignore lockfiles and generated noise if present.",
    "Return concise findings with path, optional line (new-file side), severity, message, and optional suggestion.",
  ].join("\n");
}

function normalizeFindingPath(path: string): string {
  return path.replace(/#part\d+$/, "");
}

function formatImpactContext(input: ReviewDiffInput): string {
  const parts: string[] = [];
  if (input.blastRadiusSummary?.trim()) {
    parts.push(input.blastRadiusSummary.trim());
  }
  const impact = input.impactSummary;
  if (impact) {
    if (impact.changedFiles?.length) {
      parts.push(`Changed files: ${impact.changedFiles.slice(0, 20).join(", ")}.`);
    }
    if (impact.directDependents?.length) {
      parts.push(
        `Direct dependents: ${impact.directDependents.slice(0, 12).join(", ")}.`,
      );
    }
    if (impact.hop2Dependents?.length) {
      parts.push(`2-hop dependents: ${impact.hop2Dependents.slice(0, 12).join(", ")}.`);
    }
    if (impact.newCycles?.length) {
      const cycle = impact.newCycles[0]?.join(" -> ") ?? "";
      parts.push(`Newly introduced cycles: ${cycle}.`);
    }
    if (impact.affectedTests?.length) {
      parts.push(`Affected tests: ${impact.affectedTests.slice(0, 12).join(", ")}.`);
    }
  }
  return parts.join(" ").slice(0, 2000);
}

export async function reviewDiffWithCredentials(
  credentials: OrgAiCredentials,
  rawInput: ReviewDiffInput,
): Promise<ReviewDiffResult> {
  const input = reviewDiffInputSchema.parse(rawInput);
  const model = createLanguageModel(credentials);
  const chunks = chunkDiffFiles(input.files);
  const findings: ReviewFinding[] = [];
  const summaries: string[] = [];

  for (const [index, chunk] of chunks.entries()) {
    if (!chunk.length) continue;
    const impactBlock = formatImpactContext(input);
    const prompt = [
      `Pull request: ${input.title}`,
      input.body ? `Description:\n${input.body.slice(0, 4000)}` : "",
      input.baseRef || input.headRef
        ? `Branches: ${input.headRef ?? "?"} → ${input.baseRef ?? "?"}`
        : "",
      impactBlock ? `Blast radius context:\n${impactBlock}` : "",
      `Diff chunk ${index + 1}/${chunks.length}:`,
      formatDiffChunk(chunk),
    ]
      .filter(Boolean)
      .join("\n\n");

    const { object } = await generateObject({
      model,
      schema: chunkResultSchema,
      system: buildSystemPrompt(input.strictness),
      prompt,
    });

    summaries.push(object.summary.trim());
    for (const finding of object.findings) {
      findings.push({
        ...finding,
        path: normalizeFindingPath(finding.path),
      });
    }
  }

  const summary =
    summaries.filter(Boolean).join("\n\n").trim() ||
    (findings.length
      ? `Found ${findings.length} potential issue(s).`
      : "No significant issues found.");

  return {
    summary,
    findings,
    outcome: outcomeFromFindings(findings, input.strictness),
  };
}

export function createAiPort(credentials: OrgAiCredentials): AiPort {
  return {
    reviewDiff: (input) => reviewDiffWithCredentials(credentials, input),
    explainFailure: async () => {
      throw new Error("explainFailure is not implemented in milestone 3");
    },
    summarisePr: async () => {
      throw new Error("summarisePr is not implemented in milestone 3");
    },
    draftEntry: async () => {
      throw new Error("draftEntry is not implemented in milestone 3");
    },
  };
}

export function createUnimplementedAiPort(): AiPort {
  const notReady = async () => {
    throw new Error("@gitzmo/ai requires org BYOK credentials");
  };
  return {
    reviewDiff: notReady,
    explainFailure: notReady,
    summarisePr: notReady,
    draftEntry: notReady,
  };
}
