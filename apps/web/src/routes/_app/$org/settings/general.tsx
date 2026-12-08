import { canUpdateOrganization } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { GeneralForm } from "#/features/settings/general-form";

export const Route = createFileRoute("/_app/$org/settings/general")({
  component: GeneralSettingsPage,
});

function GeneralSettingsPage() {
  const { organization, session } = Route.useRouteContext();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const canEdit = membership ? canUpdateOrganization(membership.role) : false;

  return (
    <div className="page">
      <header className="page-header">
        <h1>General</h1>
        <p className="muted">Organization name and identity.</p>
      </header>
      <Panel className="settings-panel">
        <GeneralForm
          organizationId={organization.id}
          name={organization.name}
          slug={organization.slug}
          canEdit={canEdit}
        />
      </Panel>
    </div>
  );
}
