import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { ReposList } from "#/features/github/repos-list";
import { listRepos } from "#/lib/github.functions";

export const Route = createFileRoute("/_app/$org/repos/")({
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    try {
      const repos = await listRepos({ data: { orgId } });
      return { repos, error: null as string | null };
    } catch (error) {
      return {
        repos: [],
        error: error instanceof Error ? error.message : "Failed to load repositories",
      };
    }
  },
  component: ReposPage,
});

function ReposPage() {
  const { organization } = Route.useRouteContext();
  const { repos, error } = Route.useLoaderData();

  return (
    <div className="page">
      <AppPageHeader
        title="Repositories"
        description="Repositories synced from connected GitHub installations."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Repositories" },
        ]}
      />

      {error ? (
        <p className="status-warn" role="alert">
          {error}
        </p>
      ) : null}

      <ReposList
        orgSlug={organization.slug}
        repos={repos}
        headingActions={
          <Link
            to="/$org/settings/connections"
            params={{ org: organization.slug }}
            search={{}}
            className="sdk-button"
          >
            + Connect repository
          </Link>
        }
      />
    </div>
  );
}
