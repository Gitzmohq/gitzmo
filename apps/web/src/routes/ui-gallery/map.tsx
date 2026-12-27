import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoTabs } from "#/components/shell/repo-tabs";
import { RepoMapPage } from "#/features/map/map-page";
import {
  previewArchitectureMermaid,
  previewMapEdges,
  previewMapFiles,
  previewMapSnapshot,
} from "#/features/map/preview-seed";

export const Route = createFileRoute("/ui-gallery/map")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
    view: search.view === "architecture" ? ("architecture" as const) : ("dependencies" as const),
  }),
  component: UiGalleryMapPage,
});

function UiGalleryMapPage() {
  const { view } = Route.useSearch();
  const [reindexPending, setReindexPending] = useState(false);

  return (
    <div className="page page-stack" data-preview="repo-map">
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
            to="/ui-gallery/repos"
            search={{ collapsed: false }}
            className="sdk-button secondary"
          >
            Connections
          </Link>
        }
      />
      <RepoTabs orgSlug="acme" repoId="1" repoName="acme/platform" />
      <RepoMapPage
        orgSlug="acme"
        repoId="1"
        repoFullName="acme/platform"
        snapshot={previewMapSnapshot}
        files={previewMapFiles}
        edges={previewMapEdges}
        architectureMermaid={previewArchitectureMermaid}
        canReindex
        reindexPending={reindexPending}
        initialView={view}
        initialSelectedPath="apps/web/src/features/map/dependency-flow.tsx"
        onReindex={() => {
          setReindexPending(true);
          window.setTimeout(() => setReindexPending(false), 800);
        }}
      />
    </div>
  );
}
