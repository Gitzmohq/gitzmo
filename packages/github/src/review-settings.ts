import { DEFAULT_IGNORE_PATHS, type StrictnessLevel, strictnessLevels } from "@gitzmo/ai";

export type RepoReviewSettingsView = {
  enabled: boolean;
  ignorePaths: string[];
  strictness: StrictnessLevel;
  reviewDrafts: boolean;
};

export const DEFAULT_REPO_REVIEW_SETTINGS: RepoReviewSettingsView = {
  enabled: true,
  ignorePaths: [...DEFAULT_IGNORE_PATHS],
  strictness: "medium",
  reviewDrafts: false,
};

export function parseIgnorePathsJson(value: string | null | undefined): string[] {
  if (!value) return [...DEFAULT_IGNORE_PATHS];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_IGNORE_PATHS];
    return parsed.filter(
      (item): item is string => typeof item === "string" && item.trim().length > 0,
    );
  } catch {
    return [...DEFAULT_IGNORE_PATHS];
  }
}

export function serializeIgnorePaths(paths: string[]): string {
  return JSON.stringify(paths.map((p) => p.trim()).filter(Boolean));
}

export function parseStrictness(value: string | null | undefined): StrictnessLevel {
  if (value && (strictnessLevels as readonly string[]).includes(value)) {
    return value as StrictnessLevel;
  }
  return "medium";
}

export function settingsFromRow(
  row: {
    enabled: boolean;
    ignorePaths: string;
    strictness: string;
    reviewDrafts: boolean;
  } | null,
): RepoReviewSettingsView {
  if (!row) return { ...DEFAULT_REPO_REVIEW_SETTINGS };
  return {
    enabled: row.enabled,
    ignorePaths: parseIgnorePathsJson(row.ignorePaths),
    strictness: parseStrictness(row.strictness),
    reviewDrafts: row.reviewDrafts,
  };
}

/** Decide whether a PR webhook should enqueue an AI review. */
export function shouldReviewPullRequest(input: {
  action: string | null | undefined;
  draft: boolean;
  settings: RepoReviewSettingsView;
  repoEnabled: boolean;
}): boolean {
  if (!input.repoEnabled || !input.settings.enabled) return false;
  if (input.draft && !input.settings.reviewDrafts) return false;
  const action = input.action ?? "";
  return (
    action === "opened" ||
    action === "synchronize" ||
    action === "reopened" ||
    action === "ready_for_review"
  );
}
