export const EXPLAIN_PROMPT_VERSION = "v1";

export const EXPLAIN_SCOPE_TYPES = ["repo", "folder", "file", "architecture"] as const;
export type ExplainScopeType = (typeof EXPLAIN_SCOPE_TYPES)[number];

/** Default per-org daily token budget (input + output). Overridable via env. */
export const DEFAULT_EXPLAIN_DAILY_TOKEN_LIMIT = 200_000;

export const EXPLAIN_DAILY_TOKEN_LIMIT_ENV = "GITZMO_EXPLAIN_DAILY_TOKEN_LIMIT";

/** Max characters of redacted source included per file in prompts. */
export const MAX_FILE_SNIPPET_CHARS = 4_000;

/** Max files whose text is embedded in a folder/repo prompt. */
export const MAX_FILES_IN_PROMPT = 40;
