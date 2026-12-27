import { describe, expect, it } from "vitest";
import {
  buildHeatmapBuckets,
  computeKnowledgeRisk,
  computePrMetricFromEvents,
  computeReviewerWorkload,
  isBotLogin,
  isGitzmoAiReviewer,
  median,
  percentile,
  summarizeLatency,
} from "./metrics";

describe("bot detection", () => {
  it("detects bot logins", () => {
    expect(isBotLogin("dependabot[bot]")).toBe(true);
    expect(isBotLogin("renovate")).toBe(true);
    expect(isBotLogin("gitzmo-bot")).toBe(true);
    expect(isBotLogin("alice")).toBe(false);
    expect(isBotLogin(null)).toBe(false);
  });

  it("detects gitzmo AI reviewers", () => {
    expect(isGitzmoAiReviewer("gitzmo-bot[bot]")).toBe(true);
    expect(isGitzmoAiReviewer("gitzmo-bot", "gitzmo-bot")).toBe(true);
    expect(isGitzmoAiReviewer("alice")).toBe(false);
  });
});

describe("percentile helpers", () => {
  it("computes median and p90", () => {
    expect(median([1, 3, 2])).toBe(2);
    expect(percentile([1, 2, 3, 4, 5], 90)).toBeCloseTo(4.6);
    expect(percentile([], 50)).toBeNull();
    expect(summarizeLatency([10, 20, 30, 40, 50])).toEqual({
      median: 30,
      p90: 46,
      count: 5,
    });
  });
});

describe("computePrMetricFromEvents", () => {
  it("excludes bots and gitzmo AI from human review timing", () => {
    const createdAt = new Date("2026-01-01T10:00:00Z");
    const metric = computePrMetricFromEvents({
      createdAt,
      mergedAt: new Date("2026-01-01T16:00:00Z"),
      closedAt: null,
      authorLogin: "alice",
      events: [{ eventType: "opened", occurredAt: createdAt, actorLogin: "alice" }],
      reviews: [
        {
          state: "COMMENTED",
          authorLogin: "dependabot[bot]",
          submittedAt: new Date("2026-01-01T10:30:00Z"),
        },
        {
          state: "COMMENTED",
          authorLogin: "gitzmo-bot[bot]",
          submittedAt: new Date("2026-01-01T11:00:00Z"),
        },
        {
          state: "APPROVED",
          authorLogin: "bob",
          submittedAt: new Date("2026-01-01T12:00:00Z"),
        },
      ],
    });

    expect(metric.botReviewCount).toBe(1);
    expect(metric.gitzmoAiReviewCount).toBe(1);
    expect(metric.humanReviewCount).toBe(1);
    expect(metric.firstHumanReviewAt?.toISOString()).toBe("2026-01-01T12:00:00.000Z");
    expect(metric.timeToFirstHumanReviewSeconds).toBe(2 * 60 * 60);
    expect(metric.timeToFirstApprovalSeconds).toBe(2 * 60 * 60);
    expect(metric.timeToMergeSeconds).toBe(6 * 60 * 60);
  });

  it("uses ready_for_review as the latency start when present", () => {
    const createdAt = new Date("2026-01-01T08:00:00Z");
    const readyAt = new Date("2026-01-01T10:00:00Z");
    const metric = computePrMetricFromEvents({
      createdAt,
      mergedAt: null,
      closedAt: null,
      authorLogin: "alice",
      events: [
        { eventType: "opened", occurredAt: createdAt, actorLogin: "alice" },
        { eventType: "ready_for_review", occurredAt: readyAt, actorLogin: "alice" },
      ],
      reviews: [
        {
          state: "APPROVED",
          authorLogin: "bob",
          submittedAt: new Date("2026-01-01T11:00:00Z"),
        },
      ],
    });
    expect(metric.readyAt?.toISOString()).toBe(readyAt.toISOString());
    expect(metric.timeToFirstApprovalSeconds).toBe(60 * 60);
  });
});

describe("heatmap and workload", () => {
  it("buckets events by weekday and hour in a timezone", () => {
    // 2026-01-05 is a Monday.
    const grid = buildHeatmapBuckets(
      [{ at: new Date("2026-01-05T15:30:00Z"), kind: "opened" }],
      "UTC",
    );
    expect(grid[1]?.[15]).toBe(1);
  });

  it("computes reviewer workload shares", () => {
    const result = computeReviewerWorkload([
      { reviewer: "bob", count: 3 },
      { reviewer: "cara", count: 1 },
    ]);
    expect(result.topShare).toBe(0.75);
    expect(result.reviewers[0]?.reviewer).toBe("bob");
  });

  it("flags single-author knowledge risk", () => {
    const risk = computeKnowledgeRisk([
      { path: "a.ts", authors: ["alice"] },
      { path: "b.ts", authors: ["alice", "bob"] },
      { path: "c.ts", authors: ["cara"] },
    ]);
    expect(risk.singleAuthorFiles).toBe(2);
    expect(risk.total).toBe(3);
    expect(risk.ratio).toBeCloseTo(2 / 3);
  });
});
