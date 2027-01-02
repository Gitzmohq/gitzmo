import type { AnalyticsRangePreset } from "@gitzmo/analytics";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useTransition } from "react";
import {
  AnalyticsDashboard,
  type AnalyticsDashboardProps,
  type AnalyticsFilters,
} from "#/features/analytics/analytics-dashboard";
import { hasAnalytics } from "#/generated/features";
import { getAnalyticsDashboard, triggerAnalyticsBackfill } from "#/lib/analytics.functions";

type AnalyticsSearch = {
  range?: AnalyticsRangePreset;
  from?: string;
  to?: string;
  repo?: string;
};

function parseRange(value: unknown): AnalyticsRangePreset {
  if (value === "7d" || value === "30d" || value === "90d" || value === "custom") return value;
  return "30d";
}

export const Route = createFileRoute("/_app/$org/analytics")({
  beforeLoad: () => {
    if (!hasAnalytics) throw notFound();
  },
  validateSearch: (search: Record<string, unknown>): AnalyticsSearch => ({
    range: parseRange(search.range),
    from: typeof search.from === "string" ? search.from : undefined,
    to: typeof search.to === "string" ? search.to : undefined,
    repo: typeof search.repo === "string" ? search.repo : undefined,
  }),
  loaderDeps: ({ search }) => ({
    range: search.range,
    from: search.from,
    to: search.to,
    repo: search.repo,
  }),
  loader: async ({ context, deps }) => {
    const orgId = context.organization.id as string;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    return getAnalyticsDashboard({
      data: {
        orgId,
        timeZone,
        rangePreset: deps.range,
        from: deps.from,
        to: deps.to,
        repoId: deps.repo,
      },
    });
  },
  component: OrgAnalyticsPage,
});

function OrgAnalyticsPage() {
  const { organization } = Route.useRouteContext();
  const search = Route.useSearch();
  const data = Route.useLoaderData();
  const navigate = useNavigate({ from: Route.fullPath });
  const [pending, startTransition] = useTransition();
  const [local, setLocal] = useState(data);

  useEffect(() => {
    setLocal(data);
  }, [data]);

  const filters: AnalyticsFilters = {
    rangePreset: search.range ?? "30d",
    from: search.from ?? local.range.from,
    to: search.to ?? local.range.to,
    repoId: search.repo,
  };

  const onFiltersChange = (next: AnalyticsFilters) => {
    void navigate({
      search: {
        range: next.rangePreset,
        from: next.rangePreset === "custom" ? next.from : undefined,
        to: next.rangePreset === "custom" ? next.to : undefined,
        repo: next.repoId,
      },
    });
  };

  const onBackfill = () => {
    startTransition(async () => {
      await triggerAnalyticsBackfill({
        data: { orgId: organization.id, repoId: search.repo },
      });
      const next = await getAnalyticsDashboard({
        data: {
          orgId: organization.id,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          rangePreset: search.range,
          from: search.from,
          to: search.to,
          repoId: search.repo,
        },
      });
      setLocal(next);
    });
  };

  const props: AnalyticsDashboardProps = {
    orgSlug: organization.slug,
    orgName: organization.name,
    scope: "org",
    filters: {
      ...filters,
      from: local.range.from,
      to: local.range.to,
    },
    repoOptions: local.repos.map((row) => ({ value: row.id, label: row.fullName })),
    bottleneckQueue: local.bottleneckQueue,
    metrics: local.metrics,
    heatmap: local.heatmap,
    reviewerWorkload: local.reviewerWorkload,
    knowledgeRisk: local.knowledgeRisk,
    momentum: local.momentum,
    throughput: local.throughput,
    churn: local.churn,
    ciTrend: local.ciTrend,
    aiUsage: local.aiUsage,
    bugTrend: local.bugTrend,
    prSizeDistribution: local.prSizeDistribution,
    contributorLeaderboard: local.contributorLeaderboard,
    slowestWorkflows: local.slowestWorkflows,
    flakiestWorkflows: local.flakiestWorkflows,
    aiVerdicts: local.aiVerdicts,
    aiFindingSeverities: local.aiFindingSeverities,
    bugSeverities: local.bugSeverities,
    bugCategories: local.bugCategories,
    repoComparisons: local.repoComparisons,
    canBackfill: local.canBackfill,
    backfillPending: pending,
    onBackfill,
    onFiltersChange,
  };

  return <AnalyticsDashboard {...props} />;
}
