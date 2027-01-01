import { createFileRoute } from "@tanstack/react-router";
import { OrgPeoplePage } from "#/features/workspace/org-people-page";
import { previewOrgPeople } from "#/features/workspace/preview-seed";

export const Route = createFileRoute("/ui-gallery/workspace-people")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: WorkspacePeoplePreview,
});

function WorkspacePeoplePreview() {
  return <OrgPeoplePage orgSlug="acme" people={previewOrgPeople} />;
}
