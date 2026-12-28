import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useTransition } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { OverviewSkeleton } from "#/components/shell/route-skeletons";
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
  const [draftLayout, setDraftLayout] = useState<OverviewWidgetPreference[]>(
    loaded.overview?.layout ?? [],
  );
  const [saving, startSave] = useTransition();

  useEffect(() => {
    setOverview(loaded.overview);
    if (loaded.overview) setDraftLayout(loaded.overview.layout);
  }, [loaded.overview]);

  const openCustomize = () => {
    if (overview) setDraftLayout(overview.layout);
    setCustomizeOpen(true);
  };

  const closeCustomize = () => {
    if (overview) setDraftLayout(overview.layout);
    setCustomizeOpen(false);
  };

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
      setDraftLayout(result.layout);
      setCustomizeOpen(false);
    });
  };

  const activeLayout = customizeOpen ? draftLayout : (overview?.layout ?? []);
  const labelFor = (id: string) => overview?.catalog.find((item) => item.id === id)?.label ?? id;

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
          overview && !customizeOpen ? (
            <button type="button" className="sdk-button secondary" onClick={openCustomize}>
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

          <OverviewCustomizePanel
            open={customizeOpen}
            catalog={overview.catalog}
            layout={draftLayout}
            saving={saving}
            onClose={closeCustomize}
            onChange={setDraftLayout}
            onSave={onSaveLayout}
          />

          <OverviewDashboardGrid
            layout={activeLayout}
            editing={customizeOpen}
            labelFor={labelFor}
            onLayoutChange={setDraftLayout}
            renderWidget={(item) => {
              switch (item.id) {
                case "pr-activity":
                  return <PrActivityWidget points={overview.charts.prActivity} />;
                case "ai-verdicts":
                  return <AiVerdictsWidget rows={overview.charts.aiVerdicts} />;
                case "needs-attention":
                  return (
                    <NeedsAttentionWidget
                      orgSlug={organization.slug}
                      items={overview.needsAttention}
                    />
                  );
                case "recent-ai-reviews":
                  return (
                    <RecentAiReviewsWidget
                      orgSlug={organization.slug}
                      items={overview.recentAiReviews}
                    />
                  );
                case "ci-trend":
                  return <CiTrendWidget points={overview.charts.ciTrend} />;
                case "ci-health":
                  return (
                    <CiHealthWidget orgSlug={organization.slug} ciHealth={overview.ciHealth} />
                  );
                case "top-repos":
                  return <TopReposWidget rows={overview.charts.topRepos} />;
                case "findings-severity":
                  return <FindingsSeverityWidget rows={overview.charts.findingsSeverity} />;
                case "author-activity":
                  return <AuthorActivityWidget rows={overview.charts.authorActivity} />;
                case "quick-links":
                  return <QuickLinksWidget orgSlug={organization.slug} />;
                default:
                  return (
                    <FeatureOverviewSlot
                      widgetId={item.id}
                      orgSlug={organization.slug}
                      data={overview.featureData[item.id]}
                    />
                  );
              }
            }}
          />
        </>
      ) : null}
    </div>
  );
}
