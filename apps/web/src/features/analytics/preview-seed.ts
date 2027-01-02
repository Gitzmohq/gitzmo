import type { AnalyticsDashboardProps } from "./analytics-dashboard";

function daysBack(count: number): string[] {
  const days: string[] = [];
  const cursor = new Date("2026-06-30T12:00:00.000Z");
  for (let i = count - 1; i >= 0; i -= 1) {
    const day = new Date(cursor.getTime() - i * 24 * 60 * 60 * 1000);
    days.push(day.toISOString().slice(0, 10));
  }
  return days;
}

const DAYS = daysBack(30);

function wave(index: number, base: number, amp: number): number {
  return Math.max(0, Math.round(base + Math.sin(index / 2.4) * amp + ((index * 3) % 4)));
}

export const previewAnalyticsDashboard: Omit<
  AnalyticsDashboardProps,
  "onBackfill" | "onFiltersChange" | "backfillPending" | "canBackfill"
> = {
  orgSlug: "acme",
  orgName: "Acme Engineering",
  scope: "org",
  filters: {
    rangePreset: "30d",
    from: DAYS[0],
    to: DAYS[DAYS.length - 1],
  },
  repoOptions: [
    { value: "repo_api", label: "acme/api" },
    { value: "repo_web", label: "acme/web" },
    { value: "repo_worker", label: "acme/worker" },
  ],
  bottleneckQueue: [
    {
      id: "pr_1",
      number: 482,
      title: "Tighten webhook retry backoff",
      repoId: "repo_api",
      repoFullName: "acme/api",
      authorLogin: "ada",
      waitingSince: "2026-06-27T09:00:00.000Z",
      requestedReviewers: ["grace"],
      htmlUrl: "https://github.com/acme/api/pull/482",
    },
    {
      id: "pr_2",
      number: 219,
      title: "Add repository analytics charts",
      repoId: "repo_web",
      repoFullName: "acme/web",
      authorLogin: "linus",
      waitingSince: "2026-06-28T14:30:00.000Z",
      requestedReviewers: [],
      htmlUrl: "https://github.com/acme/web/pull/219",
    },
  ],
  metrics: {
    timeToFirstReview: { medianMs: 4.2 * 3600_000, p90Ms: 18 * 3600_000, count: 64 },
    timeToApproval: { medianMs: 11 * 3600_000, p90Ms: 36 * 3600_000, count: 58 },
    timeToMerge: { medianMs: 26 * 3600_000, p90Ms: 72 * 3600_000, count: 51 },
    reviewTurnaround: { medianMs: 3.5 * 3600_000, p90Ms: 14 * 3600_000, count: 64 },
    prsOpened: 86,
    prsMerged: 71,
    prsClosed: 9,
    commentsPerPr: 4.6,
    commentsTotal: 312,
    reviewsTotal: 148,
    commitsTotal: 420,
    ciPassRate: 0.91,
    avgCiDurationSeconds: 8 * 60,
    aiReviews: 64,
    aiFindings: 129,
    aiCostUsd: 18.42,
    promptTokens: 1_240_000,
    completionTokens: 286_000,
    bugsOpened: 17,
    bugsResolved: 11,
    coveredFrom: "2025-12-01T00:00:00.000Z",
    coveredTo: "2026-06-30T00:00:00.000Z",
    backfillStatus: "complete",
    backfillMessage: null,
  },
  heatmap: Array.from({ length: 7 }, (_, weekday) =>
    Array.from({ length: 24 }, (_, hour) => ({
      weekday,
      hour,
      value:
        weekday === 0 || weekday === 6
          ? hour >= 10 && hour <= 16
            ? 1 + (hour % 3)
            : 0
          : hour >= 9 && hour <= 18
            ? 2 + ((weekday + hour) % 5)
            : hour === 8 || hour === 19
              ? 1
              : 0,
    })),
  ).flat(),
  reviewerWorkload: [
    { login: "grace", reviews: 34, openAssigned: 3, share: 0.28 },
    { login: "ada", reviews: 27, openAssigned: 2, share: 0.22 },
    { login: "linus", reviews: 21, openAssigned: 1, share: 0.17 },
    { login: "katherine", reviews: 18, openAssigned: 4, share: 0.15 },
    { login: "margaret", reviews: 14, openAssigned: 1, share: 0.11 },
  ],
  knowledgeRisk: {
    concentratedReviewer: "grace",
    share: 0.28,
    note: "12 of 48 sampled commit clusters have a single author.",
  },
  momentum: DAYS.map((date, index) => ({
    date,
    opened: wave(index, 2, 1.4),
    merged: wave(index + 1, 1.8, 1.2),
  })),
  throughput: DAYS.map((date, index) => ({
    date,
    opened: wave(index, 2, 1.4),
    merged: wave(index + 1, 1.8, 1.2),
    closed: wave(index + 2, 0.4, 0.5),
  })),
  churn: DAYS.map((date, index) => ({
    date,
    additions: wave(index, 180, 90),
    deletions: wave(index + 3, 90, 40),
  })),
  ciTrend: DAYS.map((date, index) => {
    const successes = wave(index, 18, 5);
    const failures = wave(index + 2, 2, 1.5);
    const total = successes + failures;
    return {
      date,
      successes,
      failures,
      passRate: total === 0 ? null : successes / total,
      avgDurationSeconds: 420 + (index % 7) * 35,
    };
  }),
  aiUsage: DAYS.map((date, index) => ({
    date,
    reviews: wave(index, 2, 1.1),
    findings: wave(index + 1, 4, 2),
    costUsd: Number((0.3 + (index % 5) * 0.12 + Math.sin(index / 3) * 0.08).toFixed(3)),
  })),
  bugTrend: DAYS.map((date, index) => ({
    date,
    opened: index % 5 === 0 ? 2 : index % 3 === 0 ? 1 : 0,
    resolved: index % 4 === 0 ? 1 : 0,
  })),
  prSizeDistribution: [
    { bucket: "XS", count: 18 },
    { bucket: "S", count: 27 },
    { bucket: "M", count: 21 },
    { bucket: "L", count: 12 },
    { bucket: "XL", count: 8 },
  ],
  contributorLeaderboard: [
    { login: "ada", commits: 84, prsOpened: 19, prsMerged: 16, reviews: 27, score: 197 },
    { login: "grace", commits: 61, prsOpened: 14, prsMerged: 12, reviews: 34, score: 181 },
    { login: "linus", commits: 73, prsOpened: 17, prsMerged: 14, reviews: 21, score: 170 },
    { login: "katherine", commits: 44, prsOpened: 11, prsMerged: 9, reviews: 18, score: 121 },
    { login: "margaret", commits: 38, prsOpened: 9, prsMerged: 8, reviews: 14, score: 100 },
  ],
  slowestWorkflows: [
    {
      name: "e2e",
      runs: 42,
      failures: 4,
      failRate: 0.1,
      avgDurationSeconds: 18 * 60,
      flakeCount: 2,
    },
    {
      name: "integration",
      runs: 58,
      failures: 3,
      failRate: 0.05,
      avgDurationSeconds: 11 * 60,
      flakeCount: 1,
    },
    {
      name: "build",
      runs: 120,
      failures: 6,
      failRate: 0.05,
      avgDurationSeconds: 7 * 60,
      flakeCount: 0,
    },
  ],
  flakiestWorkflows: [
    {
      name: "e2e",
      runs: 42,
      failures: 4,
      failRate: 0.1,
      avgDurationSeconds: 18 * 60,
      flakeCount: 3,
    },
    {
      name: "flaky-browser",
      runs: 30,
      failures: 8,
      failRate: 0.27,
      avgDurationSeconds: 9 * 60,
      flakeCount: 5,
    },
    {
      name: "integration",
      runs: 58,
      failures: 3,
      failRate: 0.05,
      avgDurationSeconds: 11 * 60,
      flakeCount: 1,
    },
  ],
  aiVerdicts: [
    { name: "success", count: 41 },
    { name: "neutral", count: 14 },
    { name: "failure", count: 7 },
    { name: "cancelled", count: 2 },
  ],
  aiFindingSeverities: [
    { name: "high", count: 22 },
    { name: "medium", count: 61 },
    { name: "low", count: 46 },
  ],
  bugSeverities: [
    { name: "critical", count: 2 },
    { name: "high", count: 5 },
    { name: "medium", count: 7 },
    { name: "low", count: 3 },
  ],
  bugCategories: [
    { name: "race_condition", count: 4 },
    { name: "null_deref", count: 3 },
    { name: "auth_rls", count: 3 },
    { name: "logic_error", count: 5 },
    { name: "security", count: 2 },
  ],
  repoComparisons: [
    {
      repoId: "repo_api",
      repoFullName: "acme/api",
      prsOpened: 34,
      prsMerged: 29,
      commits: 180,
      ciPassRate: 0.93,
      aiReviews: 28,
      bugsOpened: 7,
      medianMergeSeconds: 22 * 3600,
    },
    {
      repoId: "repo_web",
      repoFullName: "acme/web",
      prsOpened: 31,
      prsMerged: 26,
      commits: 150,
      ciPassRate: 0.9,
      aiReviews: 22,
      bugsOpened: 6,
      medianMergeSeconds: 28 * 3600,
    },
    {
      repoId: "repo_worker",
      repoFullName: "acme/worker",
      prsOpened: 21,
      prsMerged: 16,
      commits: 90,
      ciPassRate: 0.88,
      aiReviews: 14,
      bugsOpened: 4,
      medianMergeSeconds: 31 * 3600,
    },
  ],
};

export const previewRepoAnalyticsDashboard: typeof previewAnalyticsDashboard = {
  ...previewAnalyticsDashboard,
  scope: "repo",
  repoName: "acme/api",
  filters: {
    ...previewAnalyticsDashboard.filters,
    repoId: "repo_api",
  },
  repoOptions: [],
  repoComparisons: [],
  bottleneckQueue: previewAnalyticsDashboard.bottleneckQueue.filter(
    (item) => item.repoId === "repo_api",
  ),
};
