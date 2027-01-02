import { assignableRoles } from "@gitzmo/auth";
import { Badge } from "@gitzmo/ui";
import { Button } from "@ui-sdk/react/button";
import { useState, useTransition } from "react";
import { EmptyState } from "#/components/illustrations";
import { authClient } from "#/lib/auth-browser";

type Member = {
  id: string;
  userId: string;
  role: string;
  user?: { name?: string; email?: string };
};

type Invitation = {
  id: string;
  email: string;
  role?: string | null;
  status: string;
};

export function MembersPanel(props: {
  organizationId: string;
  currentUserId: string;
  allowInvite: boolean;
  allowRoleChange: boolean;
  members: Member[];
  invitations: Invitation[];
}) {
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<(typeof assignableRoles)[number]>("member");
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const invitations = props.invitations.filter((invite) => invite.status === "pending");

  return (
    <>
      {props.allowInvite ? (
        <section className="settings-panel gitzmo-panel">
          <h2>Invite someone</h2>
          <form
            className="invite-form"
            onSubmit={(event) => {
              event.preventDefault();
              setStatus(null);
              startTransition(async () => {
                const result = await authClient.organization.inviteMember({
                  email,
                  role: inviteRole,
                  organizationId: props.organizationId,
                });
                if (result.error) {
                  setStatus(result.error.message || "Invite failed");
                  return;
                }
                setEmail("");
                setStatus(`Invitation sent to ${email}`);
              });
            }}
          >
            <label className="field" htmlFor="invite-email">
              <span>Email</span>
              <input
                id="invite-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                required
              />
            </label>
            <label className="field" htmlFor="invite-role">
              <span>Role</span>
              <select
                id="invite-role"
                value={inviteRole}
                onChange={(event) =>
                  setInviteRole(event.currentTarget.value as (typeof assignableRoles)[number])
                }
              >
                {assignableRoles.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <Button className="sdk-button" type="submit" disabled={pending}>
              {pending ? "Sending…" : "Send invite"}
            </Button>
          </form>
          {status ? (
            status.startsWith("Invitation sent") ? (
              <EmptyState
                illustration="success"
                size="xs"
                title="Invitation sent"
                description={status}
              />
            ) : (
              <p role="status" className="muted">
                {status}
              </p>
            )
          ) : null}
        </section>
      ) : null}

      <section className="settings-panel gitzmo-panel">
        <h2>Members</h2>
        <section className="data-table-wrap" aria-label="Members">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {props.members.map((member) => (
                <tr key={member.id}>
                  <td>
                    <div className="person-cell">
                      <strong>{member.user?.name ?? "Member"}</strong>
                      <span className="muted tiny">{member.user?.email}</span>
                    </div>
                  </td>
                  <td>
                    {props.allowRoleChange && member.userId !== props.currentUserId ? (
                      <select
                        aria-label={`Role for ${member.user?.email ?? member.id}`}
                        defaultValue={member.role}
                        onChange={(event) => {
                          void authClient.organization.updateMemberRole({
                            memberId: member.id,
                            role: event.currentTarget.value,
                            organizationId: props.organizationId,
                          });
                        }}
                      >
                        {assignableRoles.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge>{member.role}</Badge>
                    )}
                  </td>
                  <td>
                    {props.allowRoleChange && member.userId !== props.currentUserId ? (
                      <button
                        type="button"
                        className="text-button danger"
                        onClick={() => {
                          void authClient.organization.removeMember({
                            memberIdOrEmail: member.id,
                            organizationId: props.organizationId,
                          });
                        }}
                      >
                        Remove
                      </button>
                    ) : (
                      <span className="muted tiny">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </section>

      <section className="settings-panel gitzmo-panel">
        <h2>Pending invitations</h2>
        {invitations.length === 0 ? (
          <EmptyState illustration="members" size="sm" description="No pending invitations." />
        ) : (
          <ul className="invite-list">
            {invitations.map((invite) => (
              <li key={invite.id}>
                <div>
                  <strong>{invite.email}</strong>
                  <span className="muted tiny"> · {invite.role ?? "member"}</span>
                </div>
                {props.allowInvite ? (
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      void authClient.organization.cancelInvitation({
                        invitationId: invite.id,
                      });
                    }}
                  >
                    Revoke
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
