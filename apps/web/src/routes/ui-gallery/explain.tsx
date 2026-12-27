import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoTabs } from "#/components/shell/repo-tabs";
import { ExplainPanel } from "#/features/explain/explain-panel";
import {
  previewArchitectureExplanation,
  previewExplainTokenUsage,
  previewFileExplanation,
} from "#/features/explain/preview-seed";

export const Route = createFileRoute("/ui-gallery/explain")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryExplainPage,
});

function UiGalleryExplainPage() {
  return (
    <div className="page page-stack" data-preview="explain">
      <AppPageHeader
        title="acme/platform"
        description="Repository synced from GitHub."
        breadcrumbs={[
          { label: "My Organization" },
          { label: "Repositories" },
          { label: "acme/platform" },
        ]}
        actions={
          <Link
            to="/ui-gallery/map"
            search={{ collapsed: false, view: "architecture" }}
            className="sdk-button secondary"
          >
            Open Map
          </Link>
        }
      />
      <RepoTabs orgSlug="acme" repoId="1" repoName="acme/platform" />

      <div className="gz-map-layout gz-explain-preview-layout">
        <Panel title="Repo architecture explanation">
          <ExplainPanel
            scopeLabel="acme/platform architecture"
            explanation={previewArchitectureExplanation}
            tokenUsage={previewExplainTokenUsage}
            onGenerate={() => undefined}
            onRegenerate={() => undefined}
          />
        </Panel>
        <aside className="gz-map-drawer" aria-label="Explain drawer">
          <Panel title="Inspector">
            <div className="gz-map-detail-stack">
              <div className="gz-map-inspector-head">
                <p className="gz-map-inspector-path">
                  apps/web/src/features/map/dependency-flow.tsx
                </p>
                <span className="gz-map-pill">TypeScript · fan 1/6</span>
              </div>
              <ExplainPanel
                embedded
                scopeLabel="apps/web/src/features/map/dependency-flow.tsx"
                explanation={previewFileExplanation}
                tokenUsage={previewExplainTokenUsage}
                onGenerate={() => undefined}
                onRegenerate={() => undefined}
              />
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
