import { describe, expect, it } from "vitest";
import {
  compareBugsBySeverityThenDate,
  durationMs,
  formatDurationMs,
  formatTokenCost,
  labelsMentionLogin,
  matchesOrgPullFilter,
  matchesSearch,
  median,
  modularityScoreFromCycles,
  type OrgPullListItem,
  severityRank,
  titleMentionsLogin,
} from "./workspace-filters";

function pr(partial: Partial<OrgPullListItem>): OrgPullListItem {
  return {
    id: "pr_1",
    repoId: "repo_1",
    repoFullName: "acme/platform",
    number: 12,
    title: "Fix login",
    state: "open",
    draft: false,
    authorLogin: "alice",
    checksStatus: "success",
    htmlUrl: null,
    githubUpdatedAt: null,
    updatedAt: new Date().toISOString(),
    hasGitzmoReview: false,
    humanReviewCount: 0,
    mentionsLogin: false,
    ...partial,
  };
}

describe("workspace-filters", () => {
  it("ranks severities for sorting", () => {
    expect(severityRank("critical")).toBeLessThan(severityRank("high"));
    expect(
      compareBugsBySeverityThenDate(
        { severity: "high", createdAt: "2026-01-01T00:00:00.000Z" },
        { severity: "critical", createdAt: "2026-01-02T00:00:00.000Z" },
      ),
    ).toBeGreaterThan(0);
  });

  it("detects title and label mentions", () => {
    expect(titleMentionsLogin("Please review @Bob", "bob")).toBe(true);
    expect(titleMentionsLogin("Please review", "bob")).toBe(false);
    expect(labelsMentionLogin('["team","@bob"]', "bob")).toBe(true);
    expect(labelsMentionLogin('[{"name":"needs-bob"}]', "bob")).toBe(true);
  });

  it("applies org pull filters", () => {
    expect(matchesOrgPullFilter(pr({ humanReviewCount: 0 }), "needs_review", "alice")).toBe(true);
    expect(matchesOrgPullFilter(pr({ humanReviewCount: 2 }), "needs_review", "alice")).toBe(false);
    expect(matchesOrgPullFilter(pr({ hasGitzmoReview: true }), "reviewed_by_gitzmo", null)).toBe(
      true,
    );
    expect(matchesOrgPullFilter(pr({ authorLogin: "alice" }), "authored_by_me", "alice")).toBe(
      true,
    );
    expect(matchesOrgPullFilter(pr({ mentionsLogin: true }), "mentioning_me", "alice")).toBe(true);
  });

  it("matches search and computes modularity and durations", () => {
    expect(matchesSearch("acme/platform Fix login", "platform")).toBe(true);
    expect(modularityScoreFromCycles(0)).toBe(100);
    expect(modularityScoreFromCycles(4)).toBe(80);
    expect(durationMs("2026-01-01T00:00:00.000Z", "2026-01-01T00:00:02.500Z")).toBe(2500);
    expect(formatDurationMs(2500)).toBe("2.5s");
    expect(
      formatTokenCost({ promptTokens: 100, completionTokens: 50, estimatedCostUsd: 0.012 }),
    ).toBe("150 tok · $0.01");
    expect(median([1, 3, 2])).toBe(2);
  });
});
