import { canManageDatabaseSettings, resolveIsInstanceAdmin } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { DatabasePanel } from "#/features/settings/database-panel";
import { getDatabaseSettings } from "#/lib/database-settings.functions";

function isInstanceAdminUser(user: { email?: string | null; isInstanceAdmin?: boolean | null }) {
  return resolveIsInstanceAdmin({
    email: user.email,
    isInstanceAdmin: user.isInstanceAdmin,
  });
}

export const Route = createFileRoute("/_app/$org/settings/database")({
  loader: async ({ context }) => {
    const membership = context.organization.members?.find(
      (member: { userId: string }) => member.userId === context.session.user.id,
    );
    if (
      !membership ||
      !canManageDatabaseSettings({ isInstanceAdmin: isInstanceAdminUser(context.session.user) })
    ) {
      return { settings: null as Awaited<ReturnType<typeof getDatabaseSettings>> | null };
    }
    const settings = await getDatabaseSettings({ data: { orgId: context.organization.id } });
    return { settings };
  },
  component: DatabaseSettingsPage,
});

function DatabaseSettingsPage() {
  const { organization, session } = Route.useRouteContext();
  const { settings } = Route.useLoaderData();
  const canManage = canManageDatabaseSettings({
    isInstanceAdmin: isInstanceAdminUser(session.user),
  });

  return (
    <div className="page">
      <AppPageHeader
        title="Database"
        description="Instance Postgres connection URI for this self-hosted install."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "Database" },
        ]}
      />
      <Panel className="settings-panel">
        {canManage && settings ? (
          <DatabasePanel orgId={organization.id} initial={settings} />
        ) : (
          <p className="muted">You need instance admin permission to manage the database URI.</p>
        )}
      </Panel>
    </div>
  );
}
