import { createFileRoute } from "@tanstack/react-router";
import { RepoDetailSkeleton } from "#/components/shell/route-skeletons";

export const Route = createFileRoute("/ui-gallery/repo-skeleton")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryRepoSkeletonPage,
});

function UiGalleryRepoSkeletonPage() {
  return <RepoDetailSkeleton />;
}
