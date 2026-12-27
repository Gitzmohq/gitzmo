import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoTabs } from "#/components/shell/repo-tabs";
import { RepoModularityPage } from "#/features/modularity/modularity-page";
import {
  previewModularityEdges,
  previewModularityFiles,
  previewModularitySnapshot,
} from "#/features/modularity/preview-seed";

export const Route = createFileRoute("/ui-gallery/modularity")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryModularityPage,
});

function UiGalleryModularityPage() {
  const [reindexPending, setReindexPending] = useState(false);

  return (
    <div className="page page-stack" data-preview="repo-modularity">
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
      <RepoModularityPage
        orgSlug="acme"
        repoId="1"
        repoFullName="acme/platform"
        snapshot={previewModularitySnapshot}
        files={previewModularityFiles}
        edges={previewModularityEdges}
        canReindex
        reindexPending={reindexPending}
        initialSelectedPath="packages/modularity/src/graph.ts"
        onReindex={() => {
          setReindexPending(true);
          window.setTimeout(() => setReindexPending(false), 800);
        }}
      />
    </div>
  );
}
