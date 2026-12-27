import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { OverviewSkeleton } from "#/components/shell/route-skeletons";
import { OverviewCustomizePanel } from "#/features/org/overview-customize";
import type { OverviewWidgetPreference } from "#/features/org/overview-layout";
import {
  CiHealthWidget,
  FeatureOverviewSlot,
  NeedsAttentionWidget,
  QuickLinksWidget,
  RecentAiReviewsWidget,
  SetupChecklist,
} from "#/features/org/overview-widgets";
import { getOrgOverview, saveOverviewLayout } from "#/lib/overview.functions";

export const Route = createFileRoute("/_app/$org/")({
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    try {
      const overview = await getOrgOverview({ data: { orgId } });
      return { overview, error: null as string | null };
    } catch (error) {
      return {
        overview: null,
        error: error instanceof Error ? error.message : "Unable to load overview",
      };
    }
  },
  pendingComponent: OverviewSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: OverviewPage,
});

function OverviewPage() {
  const { organization } = Route.useRouteContext();
  const loaded = Route.useLoaderData();
  const [overview, setOverview] = useState(loaded.overview);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [saving, startSave] = useTransition();

  const onSaveLayout = (widgets: OverviewWidgetPreference[]) => {
    startSave(async () => {
      const result = await saveOverviewLayout({
        data: { orgId: organization.id, widgets },
      });
      setOverview((current) =>
        current
          ? {
              ...current,
              layout: result.layout,
            }
          : current,
      );
      setCustomizeOpen(false);
    });
  };

  return (
    <div className="page page-stack overview-page">
      <AppPageHeader
        title="Overview"
        description={`Daily command center for ${organization.name}.`}
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Overview" },
        ]}
        actions={
          overview ? (
            <button
              type="button"
              className="sdk-button secondary"
              onClick={() => setCustomizeOpen(true)}
            >
              Customize
            </button>
          ) : null
        }
      />

      {loaded.error ? (
        <p className="status-warn" role="alert">
          {loaded.error}
        </p>
      ) : null}

      {overview ? (
        <>
          <ul className="gz-stat-row gz-stat-row-4">
            <li>
              <Panel className="gz-stat">
                <p className="muted tiny">Installations</p>
                <p className="gz-stat-value">{overview.installationCount}</p>
              </Panel>
            </li>
            <li>
              <Panel className="gz-stat">
                <p className="muted tiny">Repositories</p>
                <p className="gz-stat-value">{overview.repoCount}</p>
              </Panel>
            </li>
            <li>
              <Panel className="gz-stat">
                <p className="muted tiny">Enabled</p>
                <p className="gz-stat-value">{overview.enabledCount}</p>
              </Panel>
            </li>
            <li>
              <Panel className="gz-stat">
                <p className="muted tiny">Open PRs</p>
                <p className="gz-stat-value">{overview.openPrCount}</p>
              </Panel>
            </li>
          </ul>

          <SetupChecklist orgSlug={organization.slug} setup={overview.setup} />

          <div className="overview-widget-stack">
            {overview.layout
              .filter((item) => item.visible)
              .map((item) => {
                switch (item.id) {
                  case "needs-attention":
                    return (
                      <NeedsAttentionWidget
                        key={item.id}
                        orgSlug={organization.slug}
                        items={overview.needsAttention}
                      />
                    );
                  case "recent-ai-reviews":
                    return (
                      <RecentAiReviewsWidget
                        key={item.id}
                        orgSlug={organization.slug}
                        items={overview.recentAiReviews}
                      />
                    );
                  case "ci-health":
                    return (
                      <CiHealthWidget
                        key={item.id}
                        orgSlug={organization.slug}
                        ciHealth={overview.ciHealth}
                      />
                    );
                  case "quick-links":
                    return <QuickLinksWidget key={item.id} orgSlug={organization.slug} />;
                  default:
                    return (
                      <FeatureOverviewSlot
                        key={item.id}
                        widgetId={item.id}
                        orgSlug={organization.slug}
                        data={overview.featureData[item.id]}
                      />
                    );
                }
              })}
          </div>

          <OverviewCustomizePanel
            open={customizeOpen}
            catalog={overview.catalog}
            layout={overview.layout}
            saving={saving}
            onClose={() => setCustomizeOpen(false)}
            onSave={onSaveLayout}
          />
        </>
      ) : null}
    </div>
  );
}
