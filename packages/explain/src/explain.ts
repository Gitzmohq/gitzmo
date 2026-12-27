import { type OrgAiCredentials, createLanguageModel } from "@gitzmo/ai";
import { generateObject } from "ai";
import { z } from "zod";
import type { ExplainScopeType } from "./constants";
import { validateMermaidDiagram } from "./mermaid";
import { buildExplainSystemPrompt, buildExplainUserPrompt } from "./prompt";
import type { ExplainContentEdge, ExplainContentFile } from "./hash";

export const explanationDetailsSchema = z.object({
  purpose: z.string(),
  responsibilities: z.array(z.string()),
  dataFlow: z.string(),
  entryPoints: z.array(z.string()),
  caveats: z.array(z.string()),
  summary: z.string(),
  mermaidDiagram: z.string().optional(),
});

export type ExplanationDetails = z.infer<typeof explanationDetailsSchema>;

export type GenerateExplanationInput = {
  credentials: OrgAiCredentials;
  scopeType: ExplainScopeType;
  scopePath: string;
  repoFullName: string;
  commitSha: string;
  files: ExplainContentFile[];
  edges: ExplainContentEdge[];
  architectureMermaid?: string;
};

export type GenerateExplanationResult = {
  summary: string;
  details: {
    purpose: string;
    responsibilities: string[];
    dataFlow: string;
    entryPoints: string[];
    caveats: string[];
  };
  mermaidDiagram: string | null;
  inputTokens: number;
  outputTokens: number;
};

export async function generateExplanation(
  input: GenerateExplanationInput,
): Promise<GenerateExplanationResult> {
  const model = createLanguageModel(input.credentials);
  const { object, usage } = await generateObject({
    model,
    schema: explanationDetailsSchema,
    system: buildExplainSystemPrompt(input.scopeType),
    prompt: buildExplainUserPrompt({
      scopeType: input.scopeType,
      scopePath: input.scopePath,
      repoFullName: input.repoFullName,
      commitSha: input.commitSha,
      files: input.files,
      edges: input.edges,
      architectureMermaid: input.architectureMermaid,
    }),
  });

  const mermaid =
    input.scopeType === "architecture"
      ? validateMermaidDiagram(object.mermaidDiagram)
      : null;

  return {
    summary: object.summary.trim(),
    details: {
      purpose: object.purpose.trim(),
      responsibilities: object.responsibilities.map((item) => item.trim()).filter(Boolean),
      dataFlow: object.dataFlow.trim(),
      entryPoints: object.entryPoints.map((item) => item.trim()).filter(Boolean),
      caveats: object.caveats.map((item) => item.trim()).filter(Boolean),
    },
    mermaidDiagram: mermaid,
    inputTokens: usage?.inputTokens ?? 0,
    outputTokens: usage?.outputTokens ?? 0,
  };
}
