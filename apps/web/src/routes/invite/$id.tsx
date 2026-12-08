import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { InviteActions } from "#/features/auth/invite-actions";
import { getSession } from "#/lib/auth.functions";

export const Route = createFileRoute("/invite/$id")({
  beforeLoad: async ({ params }) => {
    const session = await getSession();
    if (!session) {
      throw redirect({
        to: "/sign-in",
        search: { redirect: `/invite/${params.id}` },
      });
    }
    return { session, invitationId: params.id };
  },
  component: InvitePage,
});

function InvitePage() {
  const { invitationId } = Route.useRouteContext();

  return (
    <main className="auth-shell">
      <Panel className="auth-panel" aria-labelledby="invite-heading">
        <p className="brand-mark">Gitzmo</p>
        <h1 id="invite-heading">Organization invitation</h1>
        <p className="muted">Accept to join the organization, or decline to ignore this invite.</p>
        <InviteActions invitationId={invitationId} />
        <p className="muted tiny">
          <Link to="/onboarding">Back to app</Link>
        </p>
      </Panel>
    </main>
  );
}
