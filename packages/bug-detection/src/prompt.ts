import type { BugScanScope } from "./constants";
import { MIN_BUG_CONFIDENCE } from "./constants";

export type BugScanPromptFile = {
  path: string;
  language?: string | null;
  content?: string | null;
  patch?: string | null;
};

export type BugScanPromptEdge = {
  sourcePath: string;
  targetPath: string;
};

export type BugScanPromptInput = {
  scope: BugScanScope;
  repoFullName: string;
  commitSha: string;
  pullNumber?: number;
  paths?: string[];
  files: BugScanPromptFile[];
  edges: BugScanPromptEdge[];
};

export function buildBugScanSystemPrompt(): string {
  return [
    "You are Gitzmo graph-backed bug detection.",
    "Hunt only for concrete, reproducible bugs (logic errors, races, null derefs, auth/RLS gaps, resource leaks, state invariant breaks, security flaws).",
    "Do not report style nits, naming preferences, missing comments, or speculative issues.",
    "Derive rules only from docs, tests, types, or clear code contracts present in the provided context. Never invent arbitrary rules.",
    "Every finding MUST include:",
    "- exact filePath and startLine/endLine",
    "- ruleSource (docs | tests | types | code_contract)",
    `- confidence (0-100). Discard anything under ${MIN_BUG_CONFIDENCE}`,
    "- triggerTrace: concrete step-by-step inputs, call sequence, or interleaving that triggers the bug",
    "- reproduction: minimal snippet or command",
    "- suggestedPatch when a minimal fix is clear",
    "Use the dependency edges to reason about callers/callees across files.",
    "If you cannot reproduce a failure path, omit the finding.",
    "Keep security vulnerabilities factual and do not invent exploit payloads beyond what the code shows.",
  ].join("\n");
}

export function buildBugScanUserPrompt(input: BugScanPromptInput): string {
  const edgeLines = input.edges
    .slice(0, 200)
    .map((edge) => `${edge.sourcePath} -> ${edge.targetPath}`)
    .join("\n");

  const fileBlocks = input.files.map((file) => {
    const parts = [`### ${file.path}`];
    if (file.language) parts.push(`language: ${file.language}`);
    if (file.patch) {
      parts.push("```diff");
      parts.push(file.patch.slice(0, 8_000));
      parts.push("```");
    }
    if (file.content) {
      parts.push("```");
      parts.push(file.content.slice(0, 8_000));
      parts.push("```");
    }
    return parts.join("\n");
  });

  return [
    `Repository: ${input.repoFullName}`,
    `Commit: ${input.commitSha}`,
    `Scan scope: ${input.scope}`,
    input.pullNumber ? `Pull request: #${input.pullNumber}` : null,
    input.paths?.length ? `Requested paths: ${input.paths.join(", ")}` : null,
    "",
    "## Dependency edges (callers/callees at file level)",
    edgeLines || "(none indexed)",
    "",
    "## Files / diffs under review",
    fileBlocks.join("\n\n") || "(no file contents available; use structure only carefully)",
  ]
    .filter((line) => line !== null)
    .join("\n");
}
