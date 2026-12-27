import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { PullDetailSkeleton } from "#/components/shell/route-skeletons";
import { Badge } from "#/components/ui/badge";
import { ChecksBadge, PrStateBadge } from "#/components/ui/status-badge";
import { ReviewHistoryPanel } from "#/features/github/review-history-panel";
import { BlastRadiusPanel, type PullImpactView } from "#/features/impact/blast-radius-panel";
import { hasImpact } from "#/generated/features";
import { getPullRequestDetail, listAiReviewRunsForPull } from "#/lib/ai.functions";
import { getPullRequestImpact } from "#/lib/code.functions";

export const Route = createFileRoute("/_app/$org/repos/$repoId/pulls/$pullNumber")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    const pullNumber = Number(params.pullNumber);
    if (!Number.isFinite(pullNumber) || pullNumber < 1) {
      return {
        detail: null,
        runs: [],
        impact: null as PullImpactView,
        error: "Invalid pull request number.",
      };
    }
    try {
      const [detail, runs, impactResult] = await Promise.all([
        getPullRequestDetail({ data: { orgId, repoId: params.repoId, pullNumber } }),
        listAiReviewRunsForPull({ data: { orgId, repoId: params.repoId, pullNumber } }),
        hasImpact
          ? getPullRequestImpact({ data: { orgId, repoId: params.repoId, pullNumber } })
          : Promise.resolve({ impact: null as PullImpactView }),
      ]);
      return {
        detail,
        runs,
        impact: (impactResult.impact ?? null) as PullImpactView,
        error: null,
      };
    } catch (error) {
      return {
        detail: null,
        runs: [],
        impact: null as PullImpactView,
        error: error instanceof Error ? error.message : "Failed to load pull request",
      };
    }
  },
  pendingComponent: PullDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: PullRequestPage,
});

function PullRequestPage() {
  const { organization } = Route.useRouteContext();
  const params = Route.useParams();
  const { detail, runs, impact, error } = Route.useLoaderData();
  const pr = detail?.pullRequest;
  const repo = detail?.repo;

  return (
    <div className="page page-stack">
      <AppPageHeader
        title={pr ? `#${pr.number} ${pr.title}` : "Pull request"}
        description="AI review history for this pull request."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Repositories", to: "/$org/repos", params: { org: organization.slug } },
          {
            label: repo?.fullName ?? "Repository",
            to: "/$org/repos/$repoId",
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
              to="/$org/repos/$repoId"
              params={{ org: organization.slug, repoId: params.repoId }}
              className="sdk-button secondary"
            >
              Back to repo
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

      <ReviewHistoryPanel runs={runs} error={error} />
    </div>
  );
}
