import { z } from "zod";

export const aiProviderIds = ["openai", "anthropic", "google", "openai-compatible"] as const;
export type AiProviderId = (typeof aiProviderIds)[number];

export const strictnessLevels = ["low", "medium", "high"] as const;
export type StrictnessLevel = (typeof strictnessLevels)[number];

export const findingSeveritySchema = z.enum(["low", "medium", "high"]);
export type FindingSeverity = z.infer<typeof findingSeveritySchema>;

export const reviewFindingSchema = z.object({
  path: z.string().min(1),
  /** 1-based line on the new file side when available. */
  line: z.number().int().positive().nullable(),
  severity: findingSeveritySchema,
  message: z.string().min(1),
  suggestion: z.string().optional(),
});

export type ReviewFinding = z.infer<typeof reviewFindingSchema>;

export const reviewDiffResultSchema = z.object({
  summary: z.string(),
  findings: z.array(reviewFindingSchema),
  outcome: z.enum(["success", "failure", "neutral"]),
});

export type ReviewDiffResult = z.infer<typeof reviewDiffResultSchema>;

export const reviewDiffInputSchema = z.object({
  title: z.string(),
  body: z.string().optional(),
  baseRef: z.string().optional(),
  headRef: z.string().optional(),
  strictness: z.enum(strictnessLevels).default("medium"),
  files: z.array(
    z.object({
      path: z.string(),
      patch: z.string().optional(),
      status: z.string().optional(),
    }),
  ),
  /** Optional blast-radius summary from the impact module (legacy string form). */
  blastRadiusSummary: z.string().optional(),
  /** Structured blast-radius context for AI review prompts. */
  impactSummary: z
    .object({
      changedFiles: z.array(z.string()).optional(),
      directDependents: z.array(z.string()).optional(),
      hop2Dependents: z.array(z.string()).optional(),
      newCycles: z.array(z.array(z.string())).optional(),
      affectedTests: z.array(z.string()).optional(),
    })
    .optional(),
});

export type ReviewDiffInput = z.infer<typeof reviewDiffInputSchema>;

export type AiPort = {
  reviewDiff: (input: ReviewDiffInput) => Promise<ReviewDiffResult>;
  explainFailure: (input: unknown) => Promise<unknown>;
  summarisePr: (input: unknown) => Promise<unknown>;
  draftEntry: (input: unknown) => Promise<unknown>;
};

export type OrgAiCredentials = {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  baseUrl?: string | null;
};
