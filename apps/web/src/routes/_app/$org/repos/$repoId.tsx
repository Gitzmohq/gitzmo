import { canConfigureReview } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoDetailSkeleton } from "#/components/shell/route-skeletons";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { RepoReviewSettingsForm } from "#/features/github/repo-review-settings-form";
import { getRepoReviewSettings } from "#/lib/ai.functions";
import { listPullRequests, listRepos } from "#/lib/github.functions";

export const Route = createFileRoute("/_app/$org/repos/$repoId")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    try {
      const [repos, pullRequests, reviewSettings] = await Promise.all([
        listRepos({ data: { orgId } }),
        listPullRequests({ data: { orgId, repoId: params.repoId } }),
        getRepoReviewSettings({ data: { orgId, repoId: params.repoId } }),
      ]);
      const current = repos.find((item) => item.id === params.repoId);
      if (!current) {
        return {
          repo: null,
          pullRequests: [],
          reviewSettings: null,
          error: "Repository not found.",
        };
      }
      return { repo: current, pullRequests, reviewSettings, error: null };
    } catch (error) {
      return {
        repo: null,
        pullRequests: [],
        reviewSettings: null,
        error: error instanceof Error ? error.message : "Failed to load repository",
      };
    }
  },
  pendingComponent: RepoDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: RepoDetailPage,
});

function RepoDetailPage() {
  const { organization, session } = Route.useRouteContext();
  const { repo, pullRequests, reviewSettings, error } = Route.useLoaderData();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canConfigure = membership ? canConfigureReview(membership.role) : false;

  return (
    <div className="page page-stack">
      <AppPageHeader
        title={repo?.fullName ?? "Repository"}
        description="Pull requests synced from GitHub."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Repositories", to: "/$org/repos", params: { org: organization.slug } },
          { label: repo?.fullName ?? "Repository" },
        ]}
        actions={
          <Link
            to="/$org/settings/connections"
            params={{ org: organization.slug }}
            search={{}}
            className="sdk-button secondary"
          >
            Connections
          </Link>
        }
      />
      <PullRequestsPanel
        orgSlug={organization.slug}
        repoId={repo?.id}
        repoName={repo?.fullName ?? "repository"}
        pullRequests={pullRequests}
        error={error}
      />
      {repo && reviewSettings ? (
        <Panel className="settings-panel gitzmo-panel">
          <RepoReviewSettingsForm
            orgId={organization.id}
            orgSlug={organization.slug}
            repoId={repo.id}
            canConfigure={canConfigure}
            initial={reviewSettings}
          />
        </Panel>
      ) : null}
    </div>
  );
}
