import { createFileRoute } from "@tanstack/react-router";
import { AnalyticsDashboard } from "#/features/analytics/analytics-dashboard";
import { previewRepoAnalyticsDashboard } from "#/features/analytics/preview-seed";

export const Route = createFileRoute("/ui-gallery/repo-analytics")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: RepoAnalyticsPreview,
});

function RepoAnalyticsPreview() {
  return (
    <AnalyticsDashboard
      {...previewRepoAnalyticsDashboard}
      canBackfill
      onFiltersChange={() => undefined}
      onBackfill={() => undefined}
    />
  );
}
