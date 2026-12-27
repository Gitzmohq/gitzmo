import type { AnalyticsOverviewData } from "./overview-widget";

/** Server-side data loader referenced by `@gitzmo/features` codegen. */
export async function loadAnalyticsOverviewData(orgId: string): Promise<AnalyticsOverviewData> {
  const { getAnalyticsDashboard } = await import("#/lib/analytics.functions");
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const dashboard = await getAnalyticsDashboard({ data: { orgId, timeZone } });
  return {
    timeToFirstReviewMedianMs: dashboard.metrics.timeToFirstReview.medianMs,
    timeToApprovalMedianMs: dashboard.metrics.timeToApproval.medianMs,
    timeToMergeMedianMs: dashboard.metrics.timeToMerge.medianMs,
    bottleneckCount: dashboard.bottleneckQueue.length,
    momentum: dashboard.momentum.slice(-14),
  };
}
