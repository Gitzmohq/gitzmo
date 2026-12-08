import { createFileRoute, Link } from "@tanstack/react-router";
import { PullRequestsPanel } from "#/features/github/pull-requests-panel";
import { listPullRequests, listRepos } from "#/lib/github.functions";

export const Route = createFileRoute("/_app/$org/repos/$repoId")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    try {
      const [repos, pullRequests] = await Promise.all([
        listRepos({ data: { orgId } }),
        listPullRequests({ data: { orgId, repoId: params.repoId } }),
      ]);
      const current = repos.find((item) => item.id === params.repoId);
      if (!current) {
        return { repo: null, pullRequests: [], error: "Repository not found." };
      }
      return { repo: current, pullRequests, error: null };
    } catch (error) {
      return {
        repo: null,
        pullRequests: [],
        error: error instanceof Error ? error.message : "Failed to load repository",
      };
    }
  },
  component: RepoDetailPage,
});

function RepoDetailPage() {
  const { organization } = Route.useRouteContext();
  const { repo, pullRequests, error } = Route.useLoaderData();

  return (
    <div className="page">
      <header className="page-header">
        <p className="tiny">
          <Link
            to="/$org/settings/connections"
            params={{ org: organization.slug }}
            search={{}}
            className="text-button"
          >
            ← Connections
          </Link>
        </p>
        <h1>{repo?.fullName ?? "Repository"}</h1>
        <p className="muted">Pull requests synced from GitHub.</p>
      </header>
      <PullRequestsPanel
        repoName={repo?.fullName ?? "repository"}
        pullRequests={pullRequests}
        error={error}
      />
    </div>
  );
}
