import { canChangeRoles, canInvite } from "@gitzmo/auth";
import { createFileRoute } from "@tanstack/react-router";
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
      <header className="page-header">
        <h1>Members</h1>
        <p className="muted">People, roles, and pending invitations.</p>
      </header>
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
