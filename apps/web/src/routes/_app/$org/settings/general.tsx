import { canUpdateOrganization } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { GeneralForm } from "#/features/settings/general-form";
import { ThemeSelector } from "#/features/settings/theme-selector";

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
      <AppPageHeader
        title="General"
        description="Organization name, identity, and appearance."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "General" },
        ]}
      />
      <Panel className="settings-panel">
        <GeneralForm
          organizationId={organization.id}
          organizationSlug={organization.slug}
          name={organization.name}
          slug={organization.slug}
          logo={organization.logo}
          canEdit={canEdit}
        />
      </Panel>
      <Panel className="settings-panel">
        <ThemeSelector />
      </Panel>
    </div>
  );
}
