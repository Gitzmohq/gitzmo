import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ForgotPasswordForm } from "#/features/auth/auth-form";
import { AuthLayout } from "#/features/auth/auth-layout";
import { getAuthStatus, getSession } from "#/lib/auth.functions";

export const Route = createFileRoute("/forgot-password")({
  beforeLoad: async () => {
    const session = await getSession();
    if (session) {
      throw redirect({ to: "/onboarding" });
    }
  },
  loader: async () => getAuthStatus(),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const status = Route.useLoaderData();

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter the email on your account. We will send a reset link when that address exists."
      footer={
        <p>
          <Link to="/sign-in">Back to sign in</Link>
        </p>
      }
    >
      {!status.configured ? (
        <p role="status" className="status-warn">
          Auth is not configured yet. Set <code>DATABASE_URL</code>, <code>BETTER_AUTH_SECRET</code>
          , and <code>BETTER_AUTH_URL</code>.
        </p>
      ) : null}

      <ForgotPasswordForm disabled={!status.configured} />
    </AuthLayout>
  );
}
