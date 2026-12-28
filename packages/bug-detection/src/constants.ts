export const BUG_DETECTION_PROMPT_VERSION = "bug-detection.v1";

export const BUG_CATEGORIES = [
  "race_condition",
  "null_deref",
  "auth_rls",
  "resource_leak",
  "state_invariant",
  "logic_error",
  "security",
] as const;

export type BugCategory = (typeof BUG_CATEGORIES)[number];

export const BUG_LANGUAGES = [
  "typescript",
  "javascript",
  "python",
  "go",
  "rust",
  "sql",
  "other",
] as const;

export type BugLanguage = (typeof BUG_LANGUAGES)[number];

export const BUG_SEVERITIES = ["critical", "high", "medium", "low"] as const;

export type BugSeverity = (typeof BUG_SEVERITIES)[number];

export const BUG_STATUSES = ["open", "confirmed", "fixed", "false_positive", "withdrawn"] as const;

export type BugStatus = (typeof BUG_STATUSES)[number];

export const BUG_RULE_SOURCES = ["docs", "tests", "types", "code_contract"] as const;

export type BugRuleSource = (typeof BUG_RULE_SOURCES)[number];

export const BUG_VERIFIERS = [
  "gitzmo-graph-ai",
  "tla-ts",
  "semgrep",
  "ruff",
  "oxlint",
  "golangci-lint",
  "kani",
] as const;

export type BugVerifier = (typeof BUG_VERIFIERS)[number];

export const BUG_SCAN_SCOPES = ["pr", "paths", "snapshot"] as const;

export type BugScanScope = (typeof BUG_SCAN_SCOPES)[number];

/** Minimum confidence retained after the evidence gate. */
export const MIN_BUG_CONFIDENCE = 60;

export const MAX_BUGS_PER_SCAN = 25;

export const MAX_SCAN_FILES = 40;

export const MAX_FILE_SNIPPET_CHARS = 8_000;
