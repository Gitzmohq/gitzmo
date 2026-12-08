import { Badge } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { ReviewHistoryPanel } from "#/features/github/review-history-panel";
import { getPullRequestDetail, listAiReviewRunsForPull } from "#/lib/ai.functions";

export const Route = createFileRoute("/_app/$org/repos/$repoId/pulls/$pullNumber")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    const pullNumber = Number(params.pullNumber);
    if (!Number.isFinite(pullNumber) || pullNumber < 1) {
      return { detail: null, runs: [], error: "Invalid pull request number." };
    }
    try {
      const [detail, runs] = await Promise.all([
        getPullRequestDetail({ data: { orgId, repoId: params.repoId, pullNumber } }),
        listAiReviewRunsForPull({ data: { orgId, repoId: params.repoId, pullNumber } }),
      ]);
      return { detail, runs, error: null };
    } catch (error) {
      return {
        detail: null,
        runs: [],
        error: error instanceof Error ? error.message : "Failed to load pull request",
      };
    }
  },
  component: PullRequestPage,
});

function PullRequestPage() {
  const { organization } = Route.useRouteContext();
  const params = Route.useParams();
  const { detail, runs, error } = Route.useLoaderData();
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
        <div className="settings-panel gitzmo-panel">
          <div className="button-row" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
            <Badge>{pr.state}</Badge>
            {pr.draft ? <Badge>draft</Badge> : null}
            <span className="muted tiny">
              {pr.authorLogin ?? "unknown"} · checks {pr.checksStatus}
            </span>
          </div>
        </div>
      ) : null}

      <ReviewHistoryPanel runs={runs} error={error} />
    </div>
  );
}
