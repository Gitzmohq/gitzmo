import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { RepoDetailSkeleton } from "#/components/shell/route-skeletons";
import {
  mockRepoOverviewAnalytics,
  RepoOverviewCharts,
} from "#/features/analytics/repo-overview-charts";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { RepoReviewSettingsForm } from "#/features/github/repo-review-settings-form";

const mockPullRequests = [
  {
    id: "pr1",
    number: 128,
    title: "Tighten review ignore globs for generated lockfiles",
    state: "merged",
    authorLogin: "Salman-js",
    checksStatus: "success",
    htmlUrl: "https://github.com/acme/platform/pull/128",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
  },
  {
    id: "pr2",
    number: 131,
    title: "Add Dokploy-style inset shell overflow fixes",
    state: "open",
    authorLogin: "Salman-js",
    checksStatus: "pending",
    htmlUrl: "https://github.com/acme/platform/pull/131",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
  },
  {
    id: "pr3",
    number: 119,
    title: "Portal workspace switcher menus above the sidebar",
    state: "open",
    authorLogin: "ada",
    checksStatus: "success",
    htmlUrl: "https://github.com/acme/platform/pull/119",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
  },
  {
    id: "pr4",
    number: 110,
    title: "Independent scroll regions for sidebar and inset panel",
    state: "merged",
    authorLogin: "ada",
    checksStatus: "success",
    htmlUrl: "https://github.com/acme/platform/pull/110",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
  },
  {
    id: "pr5",
    number: 104,
    title: "Warm route loaders and show navigation progress",
    state: "closed",
    authorLogin: "Salman-js",
    checksStatus: "failure",
    htmlUrl: "https://github.com/acme/platform/pull/104",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 80).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 80).toISOString(),
  },
  {
    id: "pr6",
    number: 98,
    title: "Document Docker Compose self-hosting path",
    state: "merged",
    authorLogin: "ada",
    checksStatus: "success",
    htmlUrl: "https://github.com/acme/platform/pull/98",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString(),
  },
  {
    id: "pr7",
    number: 91,
    title: "Normalize relative timestamps in the PR table",
    state: "open",
    authorLogin: "Salman-js",
    checksStatus: "pending",
    htmlUrl: "https://github.com/acme/platform/pull/91",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
  },
  {
    id: "pr8",
    number: 84,
    title: "Gate AI reviews until a workspace key verifies",
    state: "merged",
    authorLogin: "ada",
    checksStatus: "success",
    htmlUrl: "https://github.com/acme/platform/pull/84",
    githubUpdatedAt: new Date(Date.now() - 1000 * 60 * 60 * 200).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 200).toISOString(),
  },
];

export const Route = createFileRoute("/ui-gallery/repo")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  // Artificial delay so the gallery can demonstrate the top progress bar + skeleton.
  loader: async () => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return { ok: true as const };
  },
  staleTime: 0,
  pendingComponent: RepoDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: UiGalleryRepoAiPage,
});

function UiGalleryRepoAiPage() {
  return (
    <div className="page page-stack">
      <RepoOverviewCharts
        orgSlug="acme"
        repoId="1"
        repoName="acme/platform"
        data={mockRepoOverviewAnalytics()}
      />
      <PullRequestsPanel repoName="acme/platform" pullRequests={mockPullRequests} error={null} />
      <Panel className="settings-panel gitzmo-panel">
        <RepoReviewSettingsForm
          orgId="org_1"
          orgSlug="acme"
          repoId="1"
          canConfigure
          initial={{
            enabled: true,
            ignorePaths: [
              "**/dist/**",
              "**/build/**",
              "**/node_modules/**",
              "pnpm-lock.yaml",
              "**/pnpm-lock.yaml",
              "**/*.min.js",
              "coverage/**",
            ],
            strictness: "medium",
            reviewDrafts: true,
            aiKeyVerified: true,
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
