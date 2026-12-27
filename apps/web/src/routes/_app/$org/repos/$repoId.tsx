import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { RepoTabs } from "#/components/shell/repo-tabs";
import { RepoDetailSkeleton } from "#/components/shell/route-skeletons";
import { listRepos } from "#/lib/github.functions";

export const Route = createFileRoute("/_app/$org/repos/$repoId")({
  loader: async ({ context, params }) => {
    const orgId = context.organization.id as string;
    try {
      const repos = await listRepos({ data: { orgId } });
      const current = repos.find((item) => item.id === params.repoId);
      if (!current) {
        return { repo: null, error: "Repository not found." };
      }
      return { repo: current, error: null };
    } catch (error) {
      return {
        repo: null,
        error: error instanceof Error ? error.message : "Failed to load repository",
      };
    }
  },
  pendingComponent: RepoDetailSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: RepoLayout,
});

function RepoLayout() {
  const { organization } = Route.useRouteContext();
  const { repo, error } = Route.useLoaderData();

  return (
    <div className="page page-stack">
      <AppPageHeader
        title={repo?.fullName ?? "Repository"}
        description={error ?? "Repository synced from GitHub."}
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
      {repo ? (
        <RepoTabs orgSlug={organization.slug} repoId={repo.id} repoName={repo.fullName} />
      ) : null}
      <Outlet />
    </div>
  );
}
