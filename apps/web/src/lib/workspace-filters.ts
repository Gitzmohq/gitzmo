export type OrgPullFilter =
  | "all"
  | "needs_review"
  | "reviewed_by_gitzmo"
  | "authored_by_me"
  | "mentioning_me";

export type OrgPullListItem = {
  id: string;
  repoId: string;
  repoFullName: string;
  number: number;
  title: string;
  state: string;
  draft: boolean;
  authorLogin: string | null;
  checksStatus: string;
  htmlUrl: string | null;
  githubUpdatedAt: Date | string | null;
  updatedAt: Date | string;
  hasGitzmoReview: boolean;
  humanReviewCount: number;
  mentionsLogin: boolean;
};

const SEVERITY_RANK: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function severityRank(severity: string): number {
  return SEVERITY_RANK[severity] ?? 99;
}

export function compareBugsBySeverityThenDate(
  a: { severity: string; createdAt: string | Date },
  b: { severity: string; createdAt: string | Date },
): number {
  const severityDiff = severityRank(a.severity) - severityRank(b.severity);
  if (severityDiff !== 0) return severityDiff;
  const aTime = new Date(a.createdAt).getTime();
  const bTime = new Date(b.createdAt).getTime();
  return bTime - aTime;
}

export function titleMentionsLogin(title: string, login: string | null | undefined): boolean {
  if (!login) return false;
  const needle = `@${login}`.toLowerCase();
  return title.toLowerCase().includes(needle);
}

export function labelsMentionLogin(
  labelsJson: string | null | undefined,
  login: string | null | undefined,
): boolean {
  if (!login || !labelsJson) return false;
  const needle = login.toLowerCase();
  try {
    const parsed = JSON.parse(labelsJson) as unknown;
    if (!Array.isArray(parsed)) return labelsJson.toLowerCase().includes(needle);
    return parsed.some((label) => {
      if (typeof label === "string") return label.toLowerCase().includes(needle);
      if (label && typeof label === "object" && "name" in label) {
        return String((label as { name: unknown }).name)
          .toLowerCase()
          .includes(needle);
      }
      return false;
    });
  } catch {
    return labelsJson.toLowerCase().includes(needle);
  }
}

export function matchesOrgPullFilter(
  item: OrgPullListItem,
  filter: OrgPullFilter,
  githubLogin: string | null,
): boolean {
  switch (filter) {
    case "needs_review":
      return item.state === "open" && !item.draft && item.humanReviewCount === 0;
    case "reviewed_by_gitzmo":
      return item.hasGitzmoReview;
    case "authored_by_me":
      if (!githubLogin || !item.authorLogin) return false;
      return item.authorLogin.toLowerCase() === githubLogin.toLowerCase();
    case "mentioning_me":
      return item.mentionsLogin;
    default:
      return true;
  }
}

export function matchesSearch(haystack: string, query: string | undefined): boolean {
  if (!query?.trim()) return true;
  return haystack.toLowerCase().includes(query.trim().toLowerCase());
}

/** Modularity score from dependency cycle count. Higher is healthier. */
export function modularityScoreFromCycles(cycleCount: number): number {
  return Math.max(0, Math.min(100, 100 - Math.max(0, cycleCount) * 5));
}

export function durationMs(
  startedAt: Date | string | null | undefined,
  completedAt: Date | string | null | undefined,
): number | null {
  if (!startedAt || !completedAt) return null;
  const start = new Date(startedAt).getTime();
  const end = new Date(completedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return end - start;
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null) return "-";
  if (ms < 1000) return `${ms}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${minutes}m ${rem}s`;
}

export function formatTokenCost(options: {
  promptTokens: number | null | undefined;
  completionTokens: number | null | undefined;
  estimatedCostUsd: number | null | undefined;
}): string {
  const prompt = options.promptTokens;
  const completion = options.completionTokens;
  const cost = options.estimatedCostUsd;
  const parts: string[] = [];
  if (prompt != null || completion != null) {
    const total = (prompt ?? 0) + (completion ?? 0);
    parts.push(`${total.toLocaleString()} tok`);
  }
  if (cost != null) {
    parts.push(cost < 0.01 ? `$${cost.toFixed(4)}` : `$${cost.toFixed(2)}`);
  }
  return parts.length ? parts.join(" · ") : "-";
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  }
  return sorted[mid] ?? null;
}
