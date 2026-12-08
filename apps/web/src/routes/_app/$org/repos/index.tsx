import { Badge, Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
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

      {error ? (
        <p className="status-warn" role="alert">
          {error}
        </p>
      ) : null}

      <Panel className="settings-panel">
        {repos.length === 0 ? (
          <p className="muted empty-state">
            No repositories yet.{" "}
            <Link
              to="/$org/settings/connections"
              params={{ org: organization.slug }}
              search={{}}
              className="text-button"
            >
              Connect GitHub
            </Link>{" "}
            to import them.
          </p>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <caption className="sr-only">Organization repositories</caption>
              <thead>
                <tr>
                  <th scope="col">Repository</th>
                  <th scope="col">Visibility</th>
                  <th scope="col">Sync</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {repos.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        to="/$org/repos/$repoId"
                        params={{ org: organization.slug, repoId: item.id }}
                        className="text-button"
                      >
                        {item.fullName}
                      </Link>
                    </td>
                    <td>{item.private ? "Private" : "Public"}</td>
                    <td>
                      <Badge>{item.syncStatus}</Badge>
                    </td>
                    <td>{item.enabled ? "Enabled" : "Disabled"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
