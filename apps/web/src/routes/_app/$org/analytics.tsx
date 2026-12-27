import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import {
  AnalyticsDashboard,
  type AnalyticsDashboardProps,
} from "#/features/analytics/analytics-dashboard";
import { hasAnalytics } from "#/generated/features";
import { getAnalyticsDashboard, triggerAnalyticsBackfill } from "#/lib/analytics.functions";

export const Route = createFileRoute("/_app/$org/analytics")({
  beforeLoad: () => {
    if (!hasAnalytics) throw notFound();
  },
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    return getAnalyticsDashboard({
      data: { orgId, timeZone },
    });
  },
  component: OrgAnalyticsPage,
});

function OrgAnalyticsPage() {
  const { organization } = Route.useRouteContext();
  const data = Route.useLoaderData();
  const [pending, startTransition] = useTransition();
  const [local, setLocal] = useState(data);

  const onBackfill = () => {
    startTransition(async () => {
      await triggerAnalyticsBackfill({ data: { orgId: organization.id } });
      const next = await getAnalyticsDashboard({
        data: {
          orgId: organization.id,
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
