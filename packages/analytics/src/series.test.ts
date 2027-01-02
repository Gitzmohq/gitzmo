import { describe, expect, it } from "vitest";
import {
  buildAiUsageSeries,
  buildBugTrendSeries,
  buildChurnSeries,
  buildCiTrendSeries,
  buildContributorLeaderboard,
  buildNamedCounts,
  buildPrSizeDistribution,
  buildRepoComparisons,
  buildThroughputSeries,
  buildWorkflowStats,
  classifyPrSize,
  enumerateDays,
  parseFindingSeverities,
  resolveAnalyticsRange,
} from "./series";

describe("resolveAnalyticsRange", () => {
  it("resolves 30d by default ending at now", () => {
    const now = new Date("2026-06-30T12:00:00.000Z");
    const range = resolveAnalyticsRange({ now });
    expect(range.preset).toBe("30d");
    expect(range.toDay).toBe("2026-06-30");
    expect(range.fromDay).toBe("2026-06-01");
  });

  it("supports custom from/to and swaps inverted ranges", () => {
    const range = resolveAnalyticsRange({
      preset: "custom",
      from: "2026-03-10",
      to: "2026-03-01",
    });
    expect(range.fromDay).toBe("2026-03-01");
    expect(range.toDay).toBe("2026-03-10");
  });
});

describe("series builders", () => {
  it("fills missing days for throughput and CI", () => {
    const days = enumerateDays("2026-01-01", "2026-01-03");
    expect(
      buildThroughputSeries(days, [{ day: "2026-01-02", prsOpened: 2, prsMerged: 1 }]),
    ).toEqual([
      { date: "2026-01-01", opened: 0, merged: 0, closed: 0 },
      { date: "2026-01-02", opened: 2, merged: 1, closed: 0 },
      { date: "2026-01-03", opened: 0, merged: 0, closed: 0 },
    ]);
    expect(
      buildCiTrendSeries(days, [
        { day: "2026-01-01", ciSuccesses: 3, ciFailures: 1, ciDurationSeconds: 400 },
      ]),
    ).toEqual([
      { date: "2026-01-01", successes: 3, failures: 1, passRate: 0.75, avgDurationSeconds: 100 },
      { date: "2026-01-02", successes: 0, failures: 0, passRate: null, avgDurationSeconds: null },
      { date: "2026-01-03", successes: 0, failures: 0, passRate: null, avgDurationSeconds: null },
    ]);
  });

  it("builds churn, AI usage, and bug trends", () => {
    const days = ["2026-02-01", "2026-02-02"];
    expect(buildChurnSeries(days, [{ day: "2026-02-01", additions: 10, deletions: 4 }])[0]).toEqual(
      { date: "2026-02-01", additions: 10, deletions: 4 },
    );
    expect(
      buildAiUsageSeries(days, [
        { day: "2026-02-02", aiReviews: 2, aiFindings: 5, aiCostUsd: 0.12 },
      ])[1],
    ).toEqual({ date: "2026-02-02", reviews: 2, findings: 5, costUsd: 0.12 });
    expect(
      buildBugTrendSeries(days, [{ day: "2026-02-01", bugsOpened: 1, bugsResolved: 2 }])[0],
    ).toEqual({ date: "2026-02-01", opened: 1, resolved: 2 });
  });

  it("classifies PR sizes and counts named values", () => {
    expect(classifyPrSize(10, 5)).toBe("XS");
    expect(classifyPrSize(100, 50)).toBe("S");
    expect(
      buildPrSizeDistribution([
        { additions: 10, deletions: 0 },
        { additions: 900, deletions: 200 },
      ]),
    ).toEqual([
      { bucket: "XS", count: 1 },
      { bucket: "S", count: 0 },
      { bucket: "M", count: 0 },
      { bucket: "L", count: 0 },
      { bucket: "XL", count: 1 },
    ]);
    expect(
      buildNamedCounts(["alice", "bob", "alice", "dependabot[bot]"], { excludeBots: true }),
    ).toEqual([
      { name: "alice", count: 2 },
      { name: "bob", count: 1 },
    ]);
  });

  it("ranks contributors and workflow stats", () => {
    const leaders = buildContributorLeaderboard({
      commits: [{ authorLogin: "ada" }, { authorLogin: "ada" }],
      openedPrs: [{ authorLogin: "ada" }],
      mergedPrs: [{ authorLogin: "grace" }],
      reviews: [{ authorLogin: "grace" }, { authorLogin: "grace" }],
    });
    expect(leaders[0]?.login).toBe("grace");
    expect(leaders[1]?.login).toBe("ada");

    const { slowest, flakiest } = buildWorkflowStats([
      {
        name: "CI",
        conclusion: "failure",
        headSha: "abc",
        durationSeconds: 120,
      },
      {
        name: "CI",
        conclusion: "success",
        headSha: "abc",
        durationSeconds: 100,
      },
      {
        name: "Deploy",
        conclusion: "success",
        headSha: "def",
        durationSeconds: 500,
      },
    ]);
    expect(slowest[0]?.name).toBe("Deploy");
    expect(flakiest[0]?.name).toBe("CI");
    expect(flakiest[0]?.flakeCount).toBe(1);
  });

  it("builds repo comparisons and parses finding severities", () => {
    const rows = buildRepoComparisons([
      {
        repoId: "r1",
        repoFullName: "acme/api",
        prsOpened: 4,
        prsMerged: 3,
        commits: 10,
        ciSuccesses: 8,
        ciFailures: 2,
        aiReviews: 5,
        bugsOpened: 1,
        medianMergeSeconds: 3600,
      },
    ]);
    expect(rows[0]?.ciPassRate).toBe(0.8);
    expect(parseFindingSeverities('[{"severity":"High"},{"severity":"low"}]')).toEqual([
      "high",
      "low",
    ]);
    expect(parseFindingSeverities("not-json")).toEqual([]);
  });
});
