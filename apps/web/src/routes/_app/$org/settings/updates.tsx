import { canViewInstanceUpdates } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { UpdatesPanel } from "#/features/settings/updates-panel";
import { getInstanceAdminStatus } from "#/lib/instance-admin.functions";
import { getUpdatesSettings } from "#/lib/updates.functions";

export const Route = createFileRoute("/_app/$org/settings/updates")({
  loader: async ({ context }) => {
    const membership = context.organization.members?.find(
      (member: { userId: string }) => member.userId === context.session.user.id,
    );
    const admin = await getInstanceAdminStatus();
    if (!membership || !canViewInstanceUpdates({ isInstanceAdmin: admin.isInstanceAdmin })) {
      return {
        settings: null as Awaited<ReturnType<typeof getUpdatesSettings>> | null,
        isInstanceAdmin: false,
      };
    }
    const settings = await getUpdatesSettings({ data: { orgId: context.organization.id } });
    return { settings, isInstanceAdmin: true };
  },
  component: UpdatesSettingsPage,
});

function UpdatesSettingsPage() {
  const { organization } = Route.useRouteContext();
  const { settings, isInstanceAdmin } = Route.useLoaderData();
  const canView = canViewInstanceUpdates({ isInstanceAdmin });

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
          <p className="muted">You need instance admin permission to view updates.</p>
        )}
      </Panel>
    </div>
  );
}
