import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { RepoReviewSettingsForm } from "#/features/github/repo-review-settings-form";

export const Route = createFileRoute("/ui-gallery/repo")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGalleryRepoAiPage,
});

function UiGalleryRepoAiPage() {
  return (
    <div className="page">
      <Panel className="settings-panel gitzmo-panel">
        <RepoReviewSettingsForm
          orgId="org_1"
          orgSlug="acme"
          repoId="1"
          canConfigure
          initial={{
            enabled: false,
            ignorePaths: ["**/dist/**", "pnpm-lock.yaml"],
            strictness: "medium",
            reviewDrafts: false,
            aiKeyVerified: false,
          }}
        />
        <p className="muted tiny" style={{ marginTop: "0.75rem" }}>
          <Link to="/ui-gallery/repos" search={{ collapsed: false }} className="text-button">
            Back to repositories
          </Link>
        </p>
      </Panel>
    </div>
  );
}
