import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AuthLayout } from "#/features/auth/auth-layout";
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
    <AuthLayout
      title="Organization invitation"
      description="Accept to join the organization, or decline to ignore this invite."
      footer={
        <p>
          <Link to="/onboarding">Back to app</Link>
        </p>
      }
    >
      <InviteActions invitationId={invitationId} />
    </AuthLayout>
  );
}
