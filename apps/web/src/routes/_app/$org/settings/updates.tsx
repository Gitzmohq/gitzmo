import { canViewInstanceUpdates } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { UpdatesPanel } from "#/features/settings/updates-panel";
import { getUpdatesSettings } from "#/lib/updates.functions";

export const Route = createFileRoute("/_app/$org/settings/updates")({
  loader: async ({ context }) => {
    const membership = context.organization.members?.find(
      (member: { userId: string }) => member.userId === context.session.user.id,
    );
    if (!membership || !canViewInstanceUpdates(membership.role)) {
      return { settings: null as Awaited<ReturnType<typeof getUpdatesSettings>> | null };
    }
    const settings = await getUpdatesSettings({ data: { orgId: context.organization.id } });
    return { settings };
  },
  component: UpdatesSettingsPage,
});

function UpdatesSettingsPage() {
  const { organization, session } = Route.useRouteContext();
  const { settings } = Route.useLoaderData();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canView = membership ? canViewInstanceUpdates(membership.role) : false;

  return (
    <div className="page">
      <AppPageHeader
        title="Updates"
        description="Instance version, available commits on main, and update actions."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "Updates" },
        ]}
      />
      <Panel className="settings-panel">
        {canView && settings ? (
          <UpdatesPanel orgId={organization.id} initial={settings} />
        ) : (
          <p className="muted">You need admin or owner permission to view instance updates.</p>
        )}
      </Panel>
    </div>
  );
}
