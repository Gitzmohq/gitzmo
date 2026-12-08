import { canConfigureRepos } from "@gitzmo/auth";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { SettingsPageSkeleton } from "#/components/shell/route-skeletons";
import { ConnectionsPanel } from "#/features/github/connections-panel";
import { listInstallations, listRepos } from "#/lib/github.functions";

export const Route = createFileRoute("/_app/$org/settings/connections")({
  validateSearch: (search: Record<string, unknown>): { linked?: boolean } => {
    if (search.linked === "1" || search.linked === true) return { linked: true };
    return {};
  },
  loader: async ({ context }) => {
    const orgId = context.organization.id as string;
    const [installations, repos] = await Promise.all([
      listInstallations({ data: { orgId } }),
      listRepos({ data: { orgId } }),
    ]);
    return { installations, repos };
  },
  pendingComponent: () => (
    <SettingsPageSkeleton
      title="Connections"
      description="GitHub App installations and repositories for this organization."
    />
  ),
  pendingMs: 200,
  pendingMinMs: 300,
  component: ConnectionsPage,
});

function ConnectionsPage() {
  const { organization, session } = Route.useRouteContext();
  const { installations, repos } = Route.useLoaderData();
  const search = Route.useSearch();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canConfigure = membership ? canConfigureRepos(membership.role) : false;

  return (
    <div className="page">
      <AppPageHeader
        title="Connections"
        description="GitHub App installations and repositories for this organization."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "Connections" },
        ]}
      />
      <ConnectionsPanel
        orgSlug={organization.slug}
        orgId={organization.id}
        canConfigure={canConfigure}
        installations={installations}
        repos={repos}
        linked={search.linked}
      />
    </div>
  );
}
