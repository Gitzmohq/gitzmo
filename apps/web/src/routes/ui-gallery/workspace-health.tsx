import { createFileRoute } from "@tanstack/react-router";
import { OrgHealthPage } from "#/features/workspace/org-health-page";
import { previewOrgHealth } from "#/features/workspace/preview-seed";

export const Route = createFileRoute("/ui-gallery/workspace-health")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: WorkspaceHealthPreview,
});

function WorkspaceHealthPreview() {
  return <OrgHealthPage orgSlug="acme" items={previewOrgHealth} />;
}
