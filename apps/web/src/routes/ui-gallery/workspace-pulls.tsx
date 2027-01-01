import { createFileRoute } from "@tanstack/react-router";
import { OrgPullsPage } from "#/features/workspace/org-pulls-page";
import { previewOrgPulls, previewRepoOptions } from "#/features/workspace/preview-seed";

export const Route = createFileRoute("/ui-gallery/workspace-pulls")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: WorkspacePullsPreview,
});

function WorkspacePullsPreview() {
  return (
    <OrgPullsPage
      orgSlug="acme"
      items={previewOrgPulls}
      total={previewOrgPulls.length}
      page={1}
      pageSize={50}
      filter="all"
      repoOptions={previewRepoOptions}
      githubLogin="bob"
      onNavigate={() => undefined}
    />
  );
}
