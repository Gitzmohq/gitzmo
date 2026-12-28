import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { AnalyticsOverviewWidget } from "#/features/analytics/overview-widget";
import { CodeHealthOverviewWidget } from "#/features/code-index/overview-widget";
import { OverviewCustomizePanel } from "#/features/org/overview-customize";
import type { OverviewWidgetPreference } from "#/features/org/overview-layout";
import {
  CiHealthWidget,
  NeedsAttentionWidget,
  QuickLinksWidget,
  RecentAiReviewsWidget,
  SetupChecklist,
} from "#/features/org/overview-widgets";
import {
  previewCiHealth,
  previewNeedsAttention,
  previewOverviewCatalog,
  previewOverviewFeatureData,
  previewOverviewLayout,
  previewOverviewSetup,
  previewOverviewStats,
  previewRecentAiReviews,
} from "#/features/org/preview-seed";
import { TimelineOverviewWidget } from "#/features/timeline/overview-widget";

export const Route = createFileRoute("/ui-gallery/overview")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
    customize:
      search.customize === true || search.customize === "1" || search.customize === "true"
        ? true
        : undefined,
  }),
  component: UiGalleryOverviewPage,
});

function UiGalleryOverviewPage() {
  const { customize } = Route.useSearch();
  const [layout, setLayout] = useState<OverviewWidgetPreference[]>(previewOverviewLayout);
  const [customizeOpen, setCustomizeOpen] = useState(Boolean(customize));

  return (
    <div className="page page-stack overview-page" data-preview="org-overview">
      <AppPageHeader
        title="Overview"
        description="Daily command center for My Organization."
        breadcrumbs={[{ label: "My Organization" }, { label: "Overview" }]}
        actions={
          <button
            type="button"
            className="sdk-button secondary"
            onClick={() => setCustomizeOpen(true)}
          >
            Customize
          </button>
        }
      />

      <ul className="gz-stat-row gz-stat-row-4">
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Installations</p>
            <p className="gz-stat-value">{previewOverviewStats.installationCount}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Repositories</p>
            <p className="gz-stat-value">{previewOverviewStats.repoCount}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Enabled</p>
            <p className="gz-stat-value">{previewOverviewStats.enabledCount}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Open PRs</p>
            <p className="gz-stat-value">{previewOverviewStats.openPrCount}</p>
          </Panel>
        </li>
      </ul>

      <SetupChecklist orgSlug="acme" setup={previewOverviewSetup} />

      <div className="overview-widget-stack">
        {layout
          .filter((item) => item.visible)
          .map((item) => {
            switch (item.id) {
              case "needs-attention":
                return (
                  <NeedsAttentionWidget
                    key={item.id}
                    orgSlug="acme"
                    items={previewNeedsAttention}
                  />
                );
              case "recent-ai-reviews":
                return (
                  <RecentAiReviewsWidget
                    key={item.id}
                    orgSlug="acme"
                    items={previewRecentAiReviews}
                  />
                );
              case "ci-health":
                return <CiHealthWidget key={item.id} orgSlug="acme" ciHealth={previewCiHealth} />;
              case "quick-links":
                return <QuickLinksWidget key={item.id} orgSlug="acme" />;
              case "analytics-snapshot":
                return (
                  <AnalyticsOverviewWidget
                    key={item.id}
                    orgSlug="acme"
                    data={previewOverviewFeatureData["analytics-snapshot"]}
                  />
                );
              case "recently-shipped":
                return (
                  <TimelineOverviewWidget
                    key={item.id}
                    orgSlug="acme"
                    data={previewOverviewFeatureData["recently-shipped"]}
                  />
                );
              case "code-health-snapshot":
                return (
                  <CodeHealthOverviewWidget
                    key={item.id}
                    orgSlug="acme"
                    data={previewOverviewFeatureData["code-health-snapshot"]}
                  />
                );
              default:
                return null;
            }
          })}
      </div>

      <OverviewCustomizePanel
        open={customizeOpen}
        catalog={previewOverviewCatalog}
        layout={layout}
        saving={false}
        onClose={() => setCustomizeOpen(false)}
        onSave={(widgets) => {
          setLayout(widgets);
          setCustomizeOpen(false);
        }}
      />
    </div>
  );
}
