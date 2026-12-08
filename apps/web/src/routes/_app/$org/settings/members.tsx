import { canChangeRoles, canInvite } from "@gitzmo/auth";
import { createFileRoute } from "@tanstack/react-router";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { MembersPanel } from "#/features/settings/members-panel";

export const Route = createFileRoute("/_app/$org/settings/members")({
  component: MembersSettingsPage,
});

function MembersSettingsPage() {
  const { organization, session } = Route.useRouteContext();
  const membership = organization.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  const role = membership?.role ?? "viewer";

  return (
    <div className="page">
      <AppPageHeader
        title="Members"
        description="People, roles, and pending invitations."
        breadcrumbs={[
          { label: organization.name, to: "/$org", params: { org: organization.slug } },
          { label: "Settings", to: "/$org/settings/general", params: { org: organization.slug } },
          { label: "Members" },
        ]}
      />
      <MembersPanel
        organizationId={organization.id}
        currentUserId={session.user.id}
        allowInvite={canInvite(role)}
        allowRoleChange={canChangeRoles(role)}
        members={organization.members ?? []}
        invitations={organization.invitations ?? []}
      />
    </div>
  );
}
