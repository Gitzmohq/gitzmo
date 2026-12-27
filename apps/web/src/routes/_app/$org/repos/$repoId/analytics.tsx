import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import {
  AnalyticsDashboard,
  type AnalyticsDashboardProps,
} from "#/features/analytics/analytics-dashboard";
import { hasAnalytics } from "#/generated/features";
import { getAnalyticsDashboard, triggerAnalyticsBackfill } from "#/lib/analytics.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/analytics")({
  beforeLoad: () => {
    if (!hasAnalytics) throw notFound();
  },
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    return getAnalyticsDashboard({
      data: {
        orgId,
        repoId: params.repoId,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      },
    });
  },
  component: RepoAnalyticsPage,
});

function RepoAnalyticsPage() {
  const { organization } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const data = Route.useLoaderData();
  const [pending, startTransition] = useTransition();
  const [local, setLocal] = useState(data);

  const onBackfill = () => {
    if (!repo) return;
    startTransition(async () => {
      await triggerAnalyticsBackfill({
        data: { orgId: organization.id, repoId: repo.id },
      });
      const next = await getAnalyticsDashboard({
        data: {
          orgId: organization.id,
          repoId: repo.id,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
      });
      setLocal(next);
    });
  };

  const props: AnalyticsDashboardProps = {
    orgSlug: organization.slug,
    orgName: organization.name,
    bottleneckQueue: local.bottleneckQueue,
    metrics: local.metrics,
    heatmap: local.heatmap,
    reviewerWorkload: local.reviewerWorkload,
    knowledgeRisk: local.knowledgeRisk,
    momentum: local.momentum,
    canBackfill: local.canBackfill,
    backfillPending: pending,
    onBackfill,
  };

  return <AnalyticsDashboard {...props} />;
}
