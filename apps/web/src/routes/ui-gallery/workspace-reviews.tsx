import { createFileRoute } from "@tanstack/react-router";
import { OrgReviewsPage } from "#/features/workspace/org-reviews-page";
import { previewOrgReviews, previewRepoOptions } from "#/features/workspace/preview-seed";

export const Route = createFileRoute("/ui-gallery/workspace-reviews")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: WorkspaceReviewsPreview,
});

function WorkspaceReviewsPreview() {
  return (
    <OrgReviewsPage
      orgSlug="acme"
      items={previewOrgReviews}
      total={previewOrgReviews.length}
      page={1}
      pageSize={50}
      missingAiKey
      repoOptions={previewRepoOptions}
      onNavigate={() => undefined}
    />
  );
}
