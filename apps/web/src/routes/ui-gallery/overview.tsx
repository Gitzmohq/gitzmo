import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import {
  AiVerdictsWidget,
  AuthorActivityWidget,
  CiTrendWidget,
  FindingsSeverityWidget,
  PrActivityWidget,
  TopReposWidget,
} from "#/features/org/overview-chart-widgets";
import { OverviewCustomizePanel } from "#/features/org/overview-customize";
import { OverviewDashboardGrid } from "#/features/org/overview-dashboard";
import type { OverviewWidgetPreference } from "#/features/org/overview-layout";
import {
  previewOverviewAiReviews,
  previewOverviewAttention,
  previewOverviewCatalog,
  previewOverviewCharts,
  previewOverviewCiHealth,
  previewOverviewFeatureData,
  previewOverviewLayout,
} from "#/features/org/overview-preview-seed";
import {
  CiHealthWidget,
  FeatureOverviewSlot,
  NeedsAttentionWidget,
  QuickLinksWidget,
  RecentAiReviewsWidget,
  SetupChecklist,
} from "#/features/org/overview-widgets";

export const Route = createFileRoute("/ui-gallery/overview")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed:
      search.collapsed === true ||
      search.collapsed === 1 ||
      search.collapsed === "1" ||
      search.collapsed === "true",
    customize:
      search.customize === true ||
      search.customize === 1 ||
      search.customize === "1" ||
      search.customize === "true",
  }),
  component: UiGalleryOverviewPage,
});

function UiGalleryOverviewPage() {
  const search = Route.useSearch();
  const [layout, setLayout] = useState<OverviewWidgetPreference[]>(previewOverviewLayout);
  const [customizeOpen, setCustomizeOpen] = useState(Boolean(search.customize));

  const labelFor = (id: string) =>
    previewOverviewCatalog.find((item) => item.id === id)?.label ?? id;

  return (
    <div className="page page-stack overview-page" data-preview="org-overview">
      <AppPageHeader
        title="Overview"
        description="Daily command center for My Organization."
        breadcrumbs={[{ label: "My Organization" }, { label: "Overview" }]}
        actions={
          customizeOpen ? null : (
            <button
              type="button"
              className="sdk-button secondary"
              onClick={() => setCustomizeOpen(true)}
            >
              Customize
            </button>
          )
        }
      />

      <ul className="gz-stat-row gz-stat-row-4">
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Installations</p>
            <p className="gz-stat-value">1</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Repositories</p>
            <p className="gz-stat-value">4</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Enabled</p>
            <p className="gz-stat-value">3</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Open PRs</p>
            <p className="gz-stat-value">12</p>
          </Panel>
        </li>
      </ul>

      <SetupChecklist
        orgSlug="acme"
        setup={{ hasInstallation: true, hasEnabledRepo: true, hasAiKey: true }}
      />

      <OverviewCustomizePanel
        open={customizeOpen}
        catalog={previewOverviewCatalog}
        layout={layout}
        onClose={() => setCustomizeOpen(false)}
        onChange={setLayout}
        onSave={(next) => {
          setLayout(next);
          setCustomizeOpen(false);
        }}
      />

      <OverviewDashboardGrid
        layout={layout}
        editing={customizeOpen}
        labelFor={labelFor}
        onLayoutChange={setLayout}
        renderWidget={(item) => {
          switch (item.id) {
            case "pr-activity":
              return <PrActivityWidget points={previewOverviewCharts.prActivity} />;
            case "ai-verdicts":
              return <AiVerdictsWidget rows={previewOverviewCharts.aiVerdicts} />;
            case "needs-attention":
              return <NeedsAttentionWidget orgSlug="acme" items={previewOverviewAttention} />;
            case "recent-ai-reviews":
              return <RecentAiReviewsWidget orgSlug="acme" items={previewOverviewAiReviews} />;
            case "ci-trend":
              return <CiTrendWidget points={previewOverviewCharts.ciTrend} />;
            case "ci-health":
              return <CiHealthWidget orgSlug="acme" ciHealth={previewOverviewCiHealth} />;
            case "top-repos":
              return <TopReposWidget rows={previewOverviewCharts.topRepos} />;
            case "findings-severity":
              return <FindingsSeverityWidget rows={previewOverviewCharts.findingsSeverity} />;
            case "author-activity":
              return <AuthorActivityWidget rows={previewOverviewCharts.authorActivity} />;
            case "quick-links":
              return <QuickLinksWidget orgSlug="acme" />;
            default:
              return (
                <FeatureOverviewSlot
                  widgetId={item.id}
                  orgSlug="acme"
                  data={
                    previewOverviewFeatureData[item.id as keyof typeof previewOverviewFeatureData]
                  }
                />
              );
          }
        }}
      />
    </div>
  );
}
