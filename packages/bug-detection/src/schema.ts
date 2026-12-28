import { z } from "zod";
import {
  BUG_CATEGORIES,
  BUG_LANGUAGES,
  BUG_RULE_SOURCES,
  BUG_SEVERITIES,
  BUG_STATUSES,
  BUG_VERIFIERS,
  MIN_BUG_CONFIDENCE,
} from "./constants";

export const bugFindingSchema = z.object({
  title: z.string().min(1).max(200),
  summary: z.string().min(1).max(2000),
  category: z.enum(BUG_CATEGORIES),
  language: z.enum(BUG_LANGUAGES),
  severity: z.enum(BUG_SEVERITIES),
  confidence: z.number().int().min(0).max(100),
  filePath: z.string().min(1),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
  ruleSource: z.enum(BUG_RULE_SOURCES),
  /** Concrete step-by-step inputs, call sequence, or interleaving that triggers the bug. */
  triggerTrace: z.string().min(1),
  reproduction: z.string().min(1),
  suggestedPatch: z.string().optional(),
  verifier: z.enum(BUG_VERIFIERS).default("gitzmo-graph-ai"),
});

export type BugFinding = z.infer<typeof bugFindingSchema>;

export const bugScanResultSchema = z.object({
  findings: z.array(bugFindingSchema),
  notes: z.string().optional(),
});

export type BugScanResult = z.infer<typeof bugScanResultSchema>;

export const bugStatusSchema = z.enum(BUG_STATUSES);

export const reportBugInputSchema = bugFindingSchema.extend({
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "slug must be lowercase kebab-case")
    .optional(),
  commitSha: z.string().min(7).optional(),
  branch: z.string().optional(),
  pullRequestId: z.string().optional(),
  status: bugStatusSchema.optional().default("open"),
});

export type ReportBugInput = z.infer<typeof reportBugInputSchema>;

export const bugExportItemSchema = z.object({
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  category: z.string(),
  language: z.string(),
  severity: z.string(),
  confidence: z.number(),
  file: z.string(),
  startLine: z.number(),
  endLine: z.number(),
  ruleSource: z.string(),
  triggerTrace: z.string(),
  reproduction: z.string(),
  suggestedPatch: z.string().nullable(),
  status: z.string(),
  verifier: z.string(),
  commitSha: z.string().nullable(),
  branch: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  resolvedAt: z.string().nullable(),
});

export type BugExportItem = z.infer<typeof bugExportItemSchema>;

export const bugsJsonSchema = z.object({
  version: z.literal(1),
  orgId: z.string().optional(),
  repoId: z.string().optional(),
  repoFullName: z.string().optional(),
  generatedAt: z.string(),
  bugs: z.array(bugExportItemSchema),
});

export type BugsJson = z.infer<typeof bugsJsonSchema>;

/** Schema used for AI structured output (strict evidence fields). */
export const aiBugFindingSchema = z.object({
  title: z.string().describe("One-sentence bug title"),
  summary: z.string().describe("What goes wrong and why it matters"),
  category: z.enum(BUG_CATEGORIES),
  language: z.enum(BUG_LANGUAGES),
  severity: z.enum(BUG_SEVERITIES),
  confidence: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe(`Confidence 0-100; below ${MIN_BUG_CONFIDENCE} will be discarded`),
  filePath: z.string().describe("Exact path of the buggy file"),
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
  ruleSource: z
    .enum(BUG_RULE_SOURCES)
    .describe("Where the violated rule comes from: docs, tests, types, or code_contract"),
  triggerTrace: z
    .string()
    .describe("Concrete step-by-step inputs, call sequence, or interleaving that triggers the bug"),
  reproduction: z.string().describe("Minimal repro snippet or command"),
  suggestedPatch: z.string().optional().describe("Minimal diff or fix guidance"),
});

export const aiBugScanSchema = z.object({
  findings: z.array(aiBugFindingSchema),
  notes: z.string().optional(),
});
