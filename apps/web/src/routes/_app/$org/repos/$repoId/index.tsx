import { canConfigureReview } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { RepoDetailSkeleton } from "#/components/shell/route-skeletons";
import {
  type RepoOverviewAnalytics,
  RepoOverviewCharts,
} from "#/features/analytics/repo-overview-charts";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { RepoReviewSettingsForm } from "#/features/github/repo-review-settings-form";
import { hasAnalytics } from "#/generated/features";
import { getRepoReviewSettings } from "#/lib/ai.functions";
import { getAnalyticsDashboard } from "#/lib/analytics.functions";
import { listPullRequests } from "#/lib/github.functions";

const repoLayoutRoute = getRouteApi("/_app/$org/repos/$repoId");

function toRepoOverviewAnalytics(
  data: Awaited<ReturnType<typeof getAnalyticsDashboard>>,
): RepoOverviewAnalytics {
  return {
    throughput: data.throughput,
    ciTrend: data.ciTrend,
    aiUsage: data.aiUsage,
    metrics: {
      prsOpened: data.metrics.prsOpened,
      prsMerged: data.metrics.prsMerged,
      commitsTotal: data.metrics.commitsTotal,
      ciPassRate: data.metrics.ciPassRate,
      aiReviews: data.metrics.aiReviews,
      aiFindings: data.metrics.aiFindings,
    },
  };
}

export const Route = createFileRoute("/_app/$org/repos/$repoId/")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    try {
      const [pullRequests, reviewSettings, analyticsResult] = await Promise.all([
        listPullRequests({ data: { orgId, repoId: params.repoId } }),
        getRepoReviewSettings({ data: { orgId, repoId: params.repoId } }),
        hasAnalytics
          ? getAnalyticsDashboard({
              data: {
                orgId,
                repoId: params.repoId,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
                rangePreset: "30d",
              },
            })
              .then((data) => ({
                analytics: toRepoOverviewAnalytics(data),
                analyticsError: null as string | null,
              }))
              .catch((error) => ({
                analytics: null as RepoOverviewAnalytics | null,
                analyticsError:
                  error instanceof Error ? error.message : "Failed to load repository analytics",
              }))
          : Promise.resolve({
              analytics: null as RepoOverviewAnalytics | null,
              analyticsError: null as string | null,
            }),
      ]);
      return {
        pullRequests,
        reviewSettings,
        analytics: analyticsResult.analytics,
        analyticsError: analyticsResult.analyticsError,
        error: null as string | null,
      };
    } catch (error) {
      return {
        pullRequests: [],
        reviewSettings: null,
        analytics: null as RepoOverviewAnalytics | null,
        analyticsError: null as string | null,
        error: error instanceof Error ? error.message : "Failed to load repository overview",
      };
    }
  },
  pendingComponent: RepoDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 0,
  component: RepoOverviewPage,
});

function RepoOverviewPage() {
  const { organization, session } = Route.useRouteContext();
  const { repo } = repoLayoutRoute.useLoaderData();
  const { pullRequests, reviewSettings, analytics, analyticsError, error } = Route.useLoaderData();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canConfigure = membership ? canConfigureReview(membership.role) : false;

  return (
    <>
      {hasAnalytics && repo ? (
        <RepoOverviewCharts
          orgSlug={organization.slug}
          repoId={repo.id}
          repoName={repo.fullName ?? "repository"}
          data={analytics}
          error={analyticsError}
        />
      ) : null}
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
