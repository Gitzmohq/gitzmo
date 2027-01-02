import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { PullDetailSkeleton } from "#/components/shell/route-skeletons";
import { Badge } from "#/components/ui/badge";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import { PrMemberCommentsPanel } from "#/features/github/pr-member-comments-panel";
import { ReviewHistoryPanel } from "#/features/github/review-history-panel";
import { BlastRadiusPanel, type PullImpactView } from "#/features/impact/blast-radius-panel";
import { hasImpact } from "#/generated/features";
import { getPullRequestDetail, listAiReviewRunsForPull } from "#/lib/ai.functions";
import { getPullRequestImpact } from "#/lib/code.functions";
import { listPrThreadComments } from "#/lib/pr-comments.functions";

export const Route = createFileRoute("/_app/$org/repos/$repoId/pulls/$pullNumber")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    const pullNumber = Number(params.pullNumber);
    if (!Number.isFinite(pullNumber) || pullNumber < 1) {
      return {
        detail: null,
        runs: [],
        impact: null as PullImpactView,
        discussion: null,
        discussionError: null,
        error: "Invalid pull request number.",
      };
    }
    try {
      const [detail, runs, impactResult, discussionResult] = await Promise.all([
        getPullRequestDetail({ data: { orgId, repoId: params.repoId, pullNumber } }),
        listAiReviewRunsForPull({ data: { orgId, repoId: params.repoId, pullNumber } }),
        hasImpact
          ? getPullRequestImpact({ data: { orgId, repoId: params.repoId, pullNumber } })
          : Promise.resolve({ impact: null as PullImpactView }),
        listPrThreadComments({ data: { orgId, repoId: params.repoId, pullNumber } }).then(
          (discussion) => ({ discussion, error: null as string | null }),
          (error: unknown) => ({
            discussion: null,
            error: error instanceof Error ? error.message : "Failed to load discussion",
          }),
        ),
      ]);
      return {
        detail,
        runs,
        impact: (impactResult.impact ?? null) as PullImpactView,
        discussion: discussionResult.discussion,
        discussionError: discussionResult.error,
        error: null,
      };
    } catch (error) {
      return {
        detail: null,
        runs: [],
        impact: null as PullImpactView,
        discussion: null,
        discussionError: null,
        error: error instanceof Error ? error.message : "Failed to load pull request",
      };
    }
  },
  pendingComponent: PullDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 0,
  component: PullRequestPage,
});

function PullRequestPage() {
  const { organization } = Route.useRouteContext();
  const params = Route.useParams();
  const { detail, runs, impact, discussion, discussionError, error } = Route.useLoaderData();
  const router = useRouter();
  const pr = detail?.pullRequest;
  const repo = detail?.repo;
  const pullNumber = Number(params.pullNumber);

  return (
    <div className="page page-stack">
      <AppPageHeader
        title={pr ? `#${pr.number} ${pr.title}` : "Pull request"}
        description="AI review history and member discussion for this pull request."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Repositories", to: "/$org/repos", params: { org: organization.slug } },
          {
            label: repo?.fullName ?? "Repository",
            to: "/$org/repos/$repoId",
            params: { org: organization.slug, repoId: params.repoId },
          },
          {
            label: "Pull requests",
            to: "/$org/repos/$repoId/pulls",
            params: { org: organization.slug, repoId: params.repoId },
          },
          { label: pr ? `#${pr.number}` : "PR" },
        ]}
        actions={
          pr?.htmlUrl ? (
            <a href={pr.htmlUrl} className="sdk-button secondary" target="_blank" rel="noreferrer">
              Open on GitHub
            </a>
          ) : (
            <Link
              to="/$org/repos/$repoId/pulls"
              params={{ org: organization.slug, repoId: params.repoId }}
              search={{}}
              className="sdk-button secondary"
            >
              Back to pull requests
            </Link>
          )
        }
      />

      {error ? (
        <p className="status-warn" role="alert">
          {error}
        </p>
      ) : null}

      {pr ? (
        <Panel className="settings-panel gitzmo-panel">
          <div className="button-row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
            <PrStateBadge state={pr.state} />
            {pr.draft ? <Badge variant="secondary">Draft</Badge> : null}
            <ChecksBadge status={pr.checksStatus} />
            <span className="muted tiny author-cell" title={pr.authorLogin ?? undefined}>
              {pr.authorLogin ?? "unknown"}
            </span>
          </div>
        </Panel>
      ) : null}

      {hasImpact ? <BlastRadiusPanel impact={impact} /> : null}

      {pr ? (
        <PrMemberCommentsPanel
          orgId={organization.id}
          orgSlug={organization.slug}
          repoId={params.repoId}
          pullNumber={pullNumber}
          threads={discussion?.threads ?? []}
          members={discussion?.members ?? []}
          currentUserId={discussion?.currentUserId ?? ""}
          canComment={discussion?.canComment ?? false}
          error={discussionError}
          onRefresh={async () => {
            await router.invalidate();
          }}
        />
      ) : null}

      <ReviewHistoryPanel runs={runs} error={error} />
    </div>
  );
}
