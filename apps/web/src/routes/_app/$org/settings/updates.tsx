import { canViewInstanceUpdates, resolveIsInstanceAdmin } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { UpdatesPanel } from "#/features/settings/updates-panel";
import { getUpdatesSettings } from "#/lib/updates.functions";

function isInstanceAdminUser(user: { email?: string | null; isInstanceAdmin?: boolean | null }) {
  return resolveIsInstanceAdmin({
    email: user.email,
    isInstanceAdmin: user.isInstanceAdmin,
  });
}

export const Route = createFileRoute("/_app/$org/settings/updates")({
  loader: async ({ context }) => {
    const membership = context.organization.members?.find(
      (member: { userId: string }) => member.userId === context.session.user.id,
    );
    if (
      !membership ||
      !canViewInstanceUpdates({ isInstanceAdmin: isInstanceAdminUser(context.session.user) })
    ) {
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
  const canView = canViewInstanceUpdates({
    isInstanceAdmin: isInstanceAdminUser(session.user),
  });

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
