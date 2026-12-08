import { createFileRoute } from "@tanstack/react-router";
import { ReposPageSkeleton } from "#/components/shell/route-skeletons";
import { ReposList } from "#/features/github/repos-list";
import { mockRepos } from "../ui-gallery";

export const Route = createFileRoute("/ui-gallery/repos")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  pendingComponent: ReposPageSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: UiGalleryReposPage,
});

function UiGalleryReposPage() {
  return (
    <div className="page">
      <ReposList
        orgSlug="acme"
        repos={mockRepos}
        forceView="grid"
        previewRepoTo="/ui-gallery/repo"
        headingActions={
          <button type="button" className="sdk-button">
            + Connect repository
          </button>
        }
      />
    </div>
  );
}
