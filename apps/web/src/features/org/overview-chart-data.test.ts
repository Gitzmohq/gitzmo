import { describe, expect, it } from "vitest";
import {
  buildAiVerdicts,
  buildAuthorActivity,
  buildCiTrendSeries,
  buildFindingsSeverity,
  buildPrActivitySeries,
  buildTopRepos,
} from "./overview-chart-data";

describe("overview chart data", () => {
  it("builds activity series for the requested day window", () => {
    const end = new Date("2026-03-20T12:00:00.000Z");
    const points = buildPrActivitySeries({
      days: 3,
      end,
      openedAt: ["2026-03-18T10:00:00.000Z", "2026-03-20T08:00:00.000Z"],
      mergedAt: ["2026-03-19T11:00:00.000Z"],
      aiReviewAt: ["2026-03-20T09:00:00.000Z", "2026-03-20T10:00:00.000Z"],
    });
    expect(points).toEqual([
      { date: "2026-03-18", prsOpened: 1, prsMerged: 0, aiReviews: 0 },
      { date: "2026-03-19", prsOpened: 0, prsMerged: 1, aiReviews: 0 },
      { date: "2026-03-20", prsOpened: 1, prsMerged: 0, aiReviews: 2 },
    ]);
  });

  it("aggregates verdicts, severity, authors, repos, and CI trend", () => {
    expect(buildAiVerdicts(["success", "failure", "success", "neutral"])).toEqual([
      { outcome: "success", count: 2 },
      { outcome: "failure", count: 1 },
      { outcome: "neutral", count: 1 },
    ]);

    expect(
      buildFindingsSeverity([
        JSON.stringify([
          { severity: "high", message: "a" },
          { severity: "low", message: "b" },
        ]),
        JSON.stringify([{ severity: "high", message: "c" }]),
      ]),
    ).toEqual([
      { severity: "high", count: 2 },
      { severity: "low", count: 1 },
    ]);

    expect(
      buildAuthorActivity({
        prAuthors: ["ada", "ada", "lee"],
        reviewAuthors: ["salman", "ada"],
        limit: 2,
      }),
    ).toEqual([
      { login: "ada", prs: 2, reviews: 1 },
      { login: "lee", prs: 1, reviews: 0 },
    ]);

    expect(
      buildTopRepos({
        repoNameById: new Map([
          ["r1", "acme/platform"],
          ["r2", "acme/docs"],
        ]),
        prRepoIds: ["r1", "r1", "r2"],
        reviewRepoIds: ["r1"],
        findingRepoCounts: [
          { repoId: "r1", findings: 4 },
          { repoId: "r2", findings: 1 },
        ],
        limit: 1,
      }),
    ).toEqual([{ repoFullName: "acme/platform", prs: 2, reviews: 1, findings: 4 }]);

    const trend = buildCiTrendSeries({
      days: 3,
      end: new Date("2026-03-20T12:00:00.000Z"),
      events: [
        {
          at: "2026-03-20T12:00:00.000Z",
          status: "completed",
          conclusion: "success",
        },
        {
          at: "2026-03-20T13:00:00.000Z",
          status: "completed",
          conclusion: "failure",
        },
        {
          at: "2026-03-20T14:00:00.000Z",
          status: "in_progress",
          conclusion: null,
        },
      ],
      isFailing: (conclusion) => conclusion === "failure",
    });
    expect(trend.find((point) => point.date === "2026-03-20")).toEqual({
      date: "2026-03-20",
      passed: 1,
      failed: 1,
      pending: 1,
    });
  });
});
