import { createFileRoute } from "@tanstack/react-router";
import { AnalyticsDashboard } from "#/features/analytics/analytics-dashboard";
import { previewAnalyticsDashboard } from "#/features/analytics/preview-seed";

export const Route = createFileRoute("/ui-gallery/analytics")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: AnalyticsPreview,
});

function AnalyticsPreview() {
  return (
    <AnalyticsDashboard
      {...previewAnalyticsDashboard}
      canBackfill
      onFiltersChange={() => undefined}
      onBackfill={() => undefined}
    />
  );
}
