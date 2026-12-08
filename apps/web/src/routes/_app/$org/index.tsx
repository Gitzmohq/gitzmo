import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { OverviewSkeleton } from "#/components/shell/route-skeletons";
import { listInstallations, listRepos } from "#/lib/github.functions";

export const Route = createFileRoute("/_app/$org/")({
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    try {
      const [installations, repos] = await Promise.all([
        listInstallations({ data: { orgId } }),
        listRepos({ data: { orgId } }),
      ]);
      return {
        installationCount: installations.length,
        repoCount: repos.length,
        enabledCount: repos.filter((repo) => repo.enabled).length,
        error: null as string | null,
      };
    } catch (error) {
      return {
        installationCount: 0,
        repoCount: 0,
        enabledCount: 0,
        error: error instanceof Error ? error.message : "Unable to load overview",
      };
    }
  },
  pendingComponent: OverviewSkeleton,
  pendingMs: 200,
  pendingMinMs: 300,
  component: OverviewPage,
});

function OverviewPage() {
  const { organization } = Route.useRouteContext();
  const data = Route.useLoaderData();

  return (
    <div className="page">
      <AppPageHeader
        title="Overview"
        description={`Workspace dashboard for ${organization.name}.`}
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Overview" },
        ]}
      />

      {data.error ? (
        <p className="status-warn" role="alert">
          {data.error}
        </p>
      ) : null}

      <ul className="gz-stat-row">
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Installations</p>
            <p className="gz-stat-value">{data.installationCount}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Repositories</p>
            <p className="gz-stat-value">{data.repoCount}</p>
          </Panel>
        </li>
        <li>
          <Panel className="gz-stat">
            <p className="muted tiny">Enabled</p>
            <p className="gz-stat-value">{data.enabledCount}</p>
          </Panel>
        </li>
      </ul>

      <Panel className="settings-panel">
        <h2>Quick links</h2>
        <div className="button-row">
          <Link
            to="/$org/repos"
            params={{ org: organization.slug }}
            className="sdk-button secondary"
          >
            Browse repositories
          </Link>
          <Link
            to="/$org/settings/connections"
            params={{ org: organization.slug }}
            search={{}}
            className="sdk-button secondary"
          >
            Manage connections
          </Link>
          <Link
            to="/$org/settings/members"
            params={{ org: organization.slug }}
            className="sdk-button secondary"
          >
            Invite members
          </Link>
        </div>
      </Panel>
    </div>
  );
}
