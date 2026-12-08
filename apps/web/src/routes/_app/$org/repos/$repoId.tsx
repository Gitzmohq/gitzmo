import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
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
        repoName={repo?.fullName ?? "repository"}
        pullRequests={pullRequests}
        error={error}
      />
    </div>
  );
}
