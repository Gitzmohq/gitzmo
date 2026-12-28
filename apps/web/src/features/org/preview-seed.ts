import type { AnalyticsOverviewData } from "#/features/analytics/overview-widget";
import type { CodeHealthOverviewData } from "#/features/code-index/overview-widget";
import {
  buildOverviewCatalog,
  defaultOverviewLayout,
  type OverviewWidgetCatalogItem,
  type OverviewWidgetPreference,
} from "#/features/org/overview-layout";
import type {
  OverviewAiReviewItem,
  OverviewAttentionItem,
  OverviewCiHealth,
  OverviewSetupStatus,
} from "#/features/org/overview-widgets";
import type { TimelineOverviewData } from "#/features/timeline/overview-widget";

const featureCatalog = [
  { id: "analytics-snapshot", label: "Analytics snapshot" },
  { id: "recently-shipped", label: "Recently shipped" },
  { id: "code-health-snapshot", label: "Code health snapshot" },
];

export const previewOverviewCatalog: OverviewWidgetCatalogItem[] =
  buildOverviewCatalog(featureCatalog);

export const previewOverviewLayout: OverviewWidgetPreference[] =
  defaultOverviewLayout(featureCatalog);

export const previewOverviewSetup: OverviewSetupStatus = {
  hasInstallation: true,
  hasEnabledRepo: true,
  hasAiKey: true,
};

export const previewOverviewStats = {
  installationCount: 2,
  repoCount: 4,
  enabledCount: 3,
  openPrCount: 12,
};

export const previewNeedsAttention: OverviewAttentionItem[] = [
  {
    id: "pr_attn_1",
    number: 248,
    title: "Add blast-radius context to AI reviews",
    repoId: "1",
    repoFullName: "acme/platform",
    authorLogin: "ada",
    checksStatus: "failure",
    reason: "failing_ci",
    age: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
  {
    id: "pr_attn_2",
    number: 91,
    title: "Polish Code City camera framing",
    repoId: "4",
    repoFullName: "acme/design-system",
    authorLogin: "lin",
    checksStatus: "pending",
    reason: "awaiting_review",
    age: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
  {
    id: "pr_attn_3",
    number: 112,
    title: "Wire MCP settings API key revoke flow",
    repoId: "1",
    repoFullName: "acme/platform",
    authorLogin: "sam",
    checksStatus: "success",
    reason: "awaiting_review",
    age: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
  },
];

export const previewRecentAiReviews: OverviewAiReviewItem[] = [
  {
    id: "review_1",
    repoId: "1",
    repoFullName: "acme/platform",
    pullNumber: 244,
    status: "completed",
    outcome: "pass",
    findingCount: 2,
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    id: "review_2",
    repoId: "4",
    repoFullName: "acme/design-system",
    pullNumber: 88,
    status: "completed",
    outcome: "fail",
    findingCount: 5,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
  },
  {
    id: "review_3",
    repoId: "1",
    repoFullName: "acme/platform",
    pullNumber: 241,
    status: "completed",
    outcome: "neutral",
    findingCount: 1,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 9).toISOString(),
  },
];

export const previewCiHealth: OverviewCiHealth = {
  passRate: 0.86,
  passed: 43,
  failing: 7,
  sampleSize: 50,
  failingRepos: [
    {
      repoId: "1",
      repoFullName: "acme/platform",
      failingCount: 4,
      htmlUrl: "https://github.com/acme/platform",
    },
    {
      repoId: "3",
      repoFullName: "acme/legacy-api",
      failingCount: 3,
      htmlUrl: "https://github.com/acme/legacy-api",
    },
  ],
  failingPrs: [
    {
      id: "pr_fail_1",
      number: 248,
      title: "Add blast-radius context to AI reviews",
      repoId: "1",
      repoFullName: "acme/platform",
    },
    {
      id: "pr_fail_2",
      number: 17,
      title: "Backfill analytics for archived repos",
      repoId: "3",
      repoFullName: "acme/legacy-api",
    },
  ],
};

export const previewAnalyticsOverview: AnalyticsOverviewData = {
  timeToFirstReviewMedianMs: 1000 * 60 * 95,
  timeToApprovalMedianMs: 1000 * 60 * 60 * 7,
  timeToMergeMedianMs: 1000 * 60 * 60 * 22,
  bottleneckCount: 3,
  momentum: [
    { date: "12-15", merged: 4, opened: 6 },
    { date: "12-16", merged: 5, opened: 4 },
    { date: "12-17", merged: 3, opened: 7 },
    { date: "12-18", merged: 6, opened: 5 },
    { date: "12-19", merged: 8, opened: 6 },
    { date: "12-20", merged: 5, opened: 3 },
    { date: "12-21", merged: 2, opened: 4 },
    { date: "12-22", merged: 7, opened: 8 },
    { date: "12-23", merged: 9, opened: 5 },
    { date: "12-24", merged: 4, opened: 2 },
    { date: "12-25", merged: 1, opened: 1 },
    { date: "12-26", merged: 3, opened: 4 },
    { date: "12-27", merged: 6, opened: 7 },
    { date: "12-28", merged: 5, opened: 6 },
  ],
};

export const previewTimelineOverview: TimelineOverviewData = {
  items: [
    {
      id: "ship_1",
      number: 240,
      title: "Ship modularity graph and Code City tabs",
      repoId: "1",
      repoFullName: "acme/platform",
      authorLogin: "ada",
      mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
      labels: ["feature", "viz"],
    },
    {
      id: "ship_2",
      number: 86,
      title: "Tighten overview widget spacing",
      repoId: "4",
      repoFullName: "acme/design-system",
      authorLogin: "lin",
      mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
      labels: ["ui"],
    },
    {
      id: "ship_3",
      number: 237,
      title: "Add impactSummary to review prompts",
      repoId: "1",
      repoFullName: "acme/platform",
      authorLogin: "sam",
      mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 40).toISOString(),
      labels: ["ai", "reviews"],
    },
    {
      id: "ship_4",
      number: 52,
      title: "Docs: MCP Streamable HTTP setup",
      repoId: "2",
      repoFullName: "acme/docs",
      authorLogin: "ada",
      mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 54).toISOString(),
      labels: ["docs"],
    },
    {
      id: "ship_5",
      number: 233,
      title: "Enable code-index retention.sweep",
      repoId: "1",
      repoFullName: "acme/platform",
      authorLogin: "kai",
      mergedAt: new Date(Date.now() - 1000 * 60 * 60 * 70).toISOString(),
      labels: ["ops"],
    },
  ],
};

export const previewCodeHealthOverview: CodeHealthOverviewData = {
  repos: [
    {
      repoId: "1",
      fullName: "acme/platform",
      grade: "B+",
      cycleCount: 2,
      hotspots: [
        "apps/web/src/features/map/dependency-flow.tsx",
        "packages/features/src/manifest.ts",
        "apps/api/src/mcp.ts",
      ],
    },
    {
      repoId: "4",
      fullName: "acme/design-system",
      grade: "A-",
      cycleCount: 0,
      hotspots: ["packages/ui/src/sidebar.tsx"],
    },
    {
      repoId: "3",
      fullName: "acme/legacy-api",
      grade: "C",
      cycleCount: 5,
      hotspots: ["src/handlers/legacy.ts", "src/db/compat.ts"],
    },
  ],
};

export const previewOverviewFeatureData: Record<string, unknown> = {
  "analytics-snapshot": previewAnalyticsOverview,
  "recently-shipped": previewTimelineOverview,
  "code-health-snapshot": previewCodeHealthOverview,
};
