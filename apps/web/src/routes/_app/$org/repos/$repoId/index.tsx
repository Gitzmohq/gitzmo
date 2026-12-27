import { canConfigureReview } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { RepoDetailSkeleton } from "#/components/shell/route-skeletons";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { RepoReviewSettingsForm } from "#/features/github/repo-review-settings-form";
import { getRepoReviewSettings } from "#/lib/ai.functions";
import { listPullRequests } from "#/lib/github.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

export const Route = createFileRoute("/_app/$org/repos/$repoId/")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    try {
      const [pullRequests, reviewSettings] = await Promise.all([
        listPullRequests({ data: { orgId, repoId: params.repoId } }),
        getRepoReviewSettings({ data: { orgId, repoId: params.repoId } }),
      ]);
      return { pullRequests, reviewSettings, error: null as string | null };
    } catch (error) {
      return {
        pullRequests: [],
        reviewSettings: null,
        error: error instanceof Error ? error.message : "Failed to load repository overview",
      };
    }
  },
  pendingComponent: RepoDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: RepoOverviewPage,
});

function RepoOverviewPage() {
  const { organization, session } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const { pullRequests, reviewSettings, error } = Route.useLoaderData();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canConfigure = membership ? canConfigureReview(membership.role) : false;

  return (
    <>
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
    </>
  );
}
