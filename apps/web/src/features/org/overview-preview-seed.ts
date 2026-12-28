import {
  buildOverviewCatalog,
  defaultOverviewLayout,
  type OverviewWidgetPreference,
} from "./overview-layout";

function dayOffset(daysAgo: number): string {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

export const previewOverviewCharts = {
  prActivity: Array.from({ length: 14 }, (_, index) => {
    const daysAgo = 13 - index;
    return {
      date: dayOffset(daysAgo),
      prsOpened: [2, 1, 3, 0, 4, 2, 1, 3, 2, 5, 1, 2, 3, 4][index] ?? 1,
      prsMerged: [1, 0, 2, 1, 2, 1, 0, 2, 1, 3, 1, 1, 2, 2][index] ?? 1,
      aiReviews: [1, 1, 2, 0, 3, 1, 2, 2, 1, 4, 2, 1, 3, 2][index] ?? 1,
    };
  }),
  aiVerdicts: [
    { outcome: "success", count: 18 },
    { outcome: "failure", count: 7 },
    { outcome: "neutral", count: 4 },
  ],
  ciTrend: Array.from({ length: 14 }, (_, index) => {
    const daysAgo = 13 - index;
    return {
      date: dayOffset(daysAgo),
      passed: [8, 6, 9, 7, 10, 8, 5, 9, 7, 11, 8, 6, 9, 10][index] ?? 6,
      failed: [1, 2, 0, 1, 2, 1, 3, 1, 0, 2, 1, 2, 1, 1][index] ?? 1,
      pending: [2, 1, 1, 0, 1, 2, 1, 1, 2, 0, 1, 1, 0, 1][index] ?? 1,
    };
  }),
  topRepos: [
    { repoFullName: "acme/platform", prs: 14, reviews: 11, findings: 9 },
    { repoFullName: "acme/design-system", prs: 8, reviews: 6, findings: 3 },
    { repoFullName: "acme/docs", prs: 5, reviews: 2, findings: 1 },
    { repoFullName: "acme/legacy-api", prs: 3, reviews: 4, findings: 7 },
  ],
  findingsSeverity: [
    { severity: "high", count: 6 },
    { severity: "medium", count: 14 },
    { severity: "low", count: 21 },
  ],
  authorActivity: [
    { login: "ada", prs: 9, reviews: 4 },
    { login: "salman", prs: 5, reviews: 8 },
    { login: "lee", prs: 4, reviews: 3 },
    { login: "mira", prs: 3, reviews: 6 },
  ],
};

export const previewOverviewAttention = [
  {
    id: "pr_1",
    number: 142,
    title: "Polish map and blast-radius surfaces",
    repoId: "1",
    repoFullName: "acme/platform",
    authorLogin: "ada",
    checksStatus: "failure",
    reason: "failing_ci" as const,
    age: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
  {
    id: "pr_2",
    number: 88,
    title: "Document invite flow edge cases",
    repoId: "2",
    repoFullName: "acme/docs",
    authorLogin: "mira",
    checksStatus: "pending",
    reason: "awaiting_review" as const,
    age: new Date(Date.now() - 1000 * 60 * 60 * 40).toISOString(),
  },
  {
    id: "pr_3",
    number: 51,
    title: "Tighten CI matrix for API packages",
    repoId: "1",
    repoFullName: "acme/platform",
    authorLogin: "lee",
    checksStatus: "success",
    reason: "awaiting_review" as const,
    age: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
  },
];

export const previewOverviewAiReviews = [
  {
    id: "run_1",
    repoId: "1",
    repoFullName: "acme/platform",
    pullNumber: 142,
    status: "completed",
    outcome: "failure",
    findingCount: 4,
    createdAt: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
  },
  {
    id: "run_2",
    repoId: "4",
    repoFullName: "acme/design-system",
    pullNumber: 33,
    status: "completed",
    outcome: "success",
    findingCount: 0,
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    id: "run_3",
    repoId: "2",
    repoFullName: "acme/docs",
    pullNumber: 88,
    status: "completed",
    outcome: "neutral",
    findingCount: 2,
    createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
  },
];

export const previewOverviewCiHealth = {
  passRate: 84,
  passed: 63,
  failing: 12,
  sampleSize: 75,
  failingRepos: [
    {
      repoId: "1",
      repoFullName: "acme/platform",
      failingCount: 5,
      htmlUrl: "https://github.com/acme/platform/actions",
    },
    {
      repoId: "3",
      repoFullName: "acme/legacy-api",
      failingCount: 4,
      htmlUrl: "https://github.com/acme/legacy-api/actions",
    },
  ],
  failingPrs: [
    {
      id: "pr_1",
      number: 142,
      title: "Polish map and blast-radius surfaces",
      repoId: "1",
      repoFullName: "acme/platform",
    },
  ],
};

export const previewOverviewFeatureData = {
  "analytics-snapshot": {
    timeToFirstReviewMedianMs: 1000 * 60 * 95,
    timeToApprovalMedianMs: 1000 * 60 * 60 * 7,
    timeToMergeMedianMs: 1000 * 60 * 60 * 18,
    bottleneckCount: 3,
    momentum: previewOverviewCharts.prActivity.map((point) => ({
      date: point.date,
      merged: point.prsMerged,
      opened: point.prsOpened,
    })),
  },
  "recently-shipped": {
    items: [
      {
        id: "ship_1",
        number: 140,
        title: "Ship modular overview widgets",
        repoId: "1",
        repoFullName: "acme/platform",
        authorLogin: "ada",
        mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
        labels: ["feature"],
      },
      {
        id: "ship_2",
        number: 30,
        title: "Refresh design tokens",
        repoId: "4",
        repoFullName: "acme/design-system",
        authorLogin: "mira",
        mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
        labels: ["ui"],
      },
    ],
  },
  "code-health-snapshot": {
    repos: [
      {
        repoId: "1",
        fullName: "acme/platform",
        grade: "B",
        cycleCount: 1,
        hotspots: [
          "packages/code-index/src/indexer.ts",
          "apps/web/src/features/map/dependency-flow.tsx",
        ],
      },
      {
        repoId: "4",
        fullName: "acme/design-system",
        grade: "A",
        cycleCount: 0,
        hotspots: [],
      },
    ],
  },
  "bugs-snapshot": {
    openCritical: 2,
    openHigh: 1,
    confirmed: 1,
    fixed: 1,
    open: 3,
    total: 5,
    topLanguages: [
      { name: "typescript", count: 2 },
      { name: "python", count: 1 },
      { name: "go", count: 1 },
      { name: "sql", count: 1 },
    ],
    topVerifiers: [
      { name: "tla-ts", count: 1 },
      { name: "ruff", count: 1 },
      { name: "golangci-lint", count: 1 },
      { name: "gitzmo-graph-ai", count: 1 },
    ],
    lastScanAt: new Date(Date.now() - 1000 * 60 * 47).toISOString(),
  },
};

const previewFeatureWidgets = [
  { id: "analytics-snapshot", label: "Analytics snapshot" },
  { id: "recently-shipped", label: "Recently shipped" },
  { id: "code-health-snapshot", label: "Code health snapshot" },
  { id: "bugs-snapshot", label: "Bugs" },
];

export function previewOverviewLayout(): OverviewWidgetPreference[] {
  return defaultOverviewLayout(previewFeatureWidgets);
}

export const previewOverviewCatalog = buildOverviewCatalog(previewFeatureWidgets);
