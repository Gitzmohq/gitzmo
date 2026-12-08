import { createFileRoute } from "@tanstack/react-router";
import { ReposPageSkeleton } from "#/components/shell/route-skeletons";

export const Route = createFileRoute("/ui-gallery/repos-skeleton")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryReposSkeletonPage,
});

function UiGalleryReposSkeletonPage() {
  return <ReposPageSkeleton />;
}
