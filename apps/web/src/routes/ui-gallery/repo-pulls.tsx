import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoTabs } from "#/components/shell/repo-tabs";
import { OrgPullsPage } from "#/features/workspace/org-pulls-page";
import { previewOrgPulls, previewRepoOptions } from "#/features/workspace/preview-seed";

export const Route = createFileRoute("/ui-gallery/repo-pulls")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryRepoPullsPage,
});

function UiGalleryRepoPullsPage() {
  const items = previewOrgPulls.filter((item) => item.repoId === "1");

  return (
    <div className="page page-stack" data-preview="repo-pulls">
      <AppPageHeader
        title="acme/platform"
        description="Repository synced from GitHub."
        breadcrumbs={[
          { label: "My Organization" },
          { label: "Repositories" },
          { label: "acme/platform" },
          { label: "Pull requests" },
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
      <OrgPullsPage
        orgSlug="acme"
        items={items}
        total={items.length}
        page={1}
        pageSize={20}
        filter="all"
        repoOptions={previewRepoOptions}
        githubLogin="ada"
        embedded
        fixedRepoId="1"
        repoName="acme/platform"
        onNavigate={() => undefined}
      />
    </div>
  );
}
