import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { Badge } from "#/components/ui/badge";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import { CodeHealthOverviewWidget } from "#/features/code-index/overview-widget";
import { BlastRadiusPanel } from "#/features/impact/blast-radius-panel";
import { previewPullImpact } from "#/features/impact/preview-seed";

export const Route = createFileRoute("/ui-gallery/impact")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryImpactPage,
});

function UiGalleryImpactPage() {
  return (
    <div className="page page-stack" data-preview="pr-blast-radius">
      <AppPageHeader
        title="#142 Polish map and blast-radius surfaces"
        description="AI review history for this pull request."
        breadcrumbs={[
          { label: "My Organization" },
          { label: "Repositories" },
          { label: "acme/platform" },
          { label: "#142" },
        ]}
        actions={
          <a
            href="https://github.com/acme/platform/pull/142"
            className="sdk-button secondary"
            target="_blank"
            rel="noreferrer"
          >
            Open on GitHub
          </a>
        }
      />

      <Panel className="settings-panel gitzmo-panel">
        <div className="button-row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
          <PrStateBadge state="open" />
          <Badge variant="secondary">Draft</Badge>
          <ChecksBadge status="pending" />
          <span className="muted tiny author-cell" title="ada">
            ada
          </span>
        </div>
      </Panel>

      <BlastRadiusPanel impact={previewPullImpact} />

      <CodeHealthOverviewWidget
        orgSlug="acme"
        data={{
          repos: [
            {
              repoId: "1",
              fullName: "acme/platform",
              grade: "B",
              cycleCount: 1,
              hotspots: [
                "packages/code-index/src/indexer.ts",
                "apps/web/src/features/map/dependency-flow.tsx",
                "packages/impact/src/blast-radius.ts",
              ],
            },
            {
              repoId: "4",
              fullName: "acme/design-system",
              grade: "A",
              cycleCount: 0,
              hotspots: [],
            },
          ],
        }}
      />

      <p className="muted tiny">
        <Link to="/ui-gallery/map" search={{ collapsed: false, view: "dependencies" }}>
          Open map preview
        </Link>
      </p>
    </div>
  );
}
