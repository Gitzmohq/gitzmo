import { createFileRoute } from "@tanstack/react-router";
import { OrgBugsPage } from "#/features/workspace/org-bugs-page";
import { previewOrgBugs, previewRepoOptions } from "#/features/workspace/preview-seed";

export const Route = createFileRoute("/ui-gallery/workspace-bugs")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: WorkspaceBugsPreview,
});

function WorkspaceBugsPreview() {
  return (
    <OrgBugsPage
      orgSlug="acme"
      items={previewOrgBugs}
      total={previewOrgBugs.length}
      page={1}
      pageSize={50}
      stats={{
        openCritical: 1,
        openHigh: 0,
        confirmed: 1,
        fixed: 0,
        falsePositiveRate: 0,
      }}
      lastScanAt={new Date(Date.now() - 1000 * 60 * 45).toISOString()}
      repoOptions={previewRepoOptions}
      onNavigate={() => undefined}
    />
  );
}
