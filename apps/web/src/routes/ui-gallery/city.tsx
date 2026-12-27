import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoTabs } from "#/components/shell/repo-tabs";
import { RepoCityPage } from "#/features/city/city-page";
import { previewCityFilesBySnapshot, previewCitySnapshots } from "#/features/city/preview-seed";

export const Route = createFileRoute("/ui-gallery/city")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryCityPage,
});

function UiGalleryCityPage() {
  const [reindexPending, setReindexPending] = useState(false);

  return (
    <div className="page page-stack" data-preview="repo-code-city">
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
      <RepoCityPage
        orgSlug="acme"
        repoId="1"
        repoFullName="acme/platform"
        snapshots={previewCitySnapshots}
        filesBySnapshot={previewCityFilesBySnapshot}
        canReindex
        reindexPending={reindexPending}
        initialSnapshotId={previewCitySnapshots.at(-1)?.id}
        initialSelectedPath="packages/code-index/src/index-repo.ts"
        onReindex={() => {
          setReindexPending(true);
          window.setTimeout(() => setReindexPending(false), 800);
        }}
      />
    </div>
  );
}
