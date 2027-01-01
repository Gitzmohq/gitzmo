import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ResetPasswordForm } from "#/features/auth/auth-form";
import { AuthLayout } from "#/features/auth/auth-layout";
import { getAuthStatus, getSession } from "#/lib/auth.functions";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    token?: string;
    error?: string;
  } => ({
    ...(typeof search.token === "string" ? { token: search.token } : {}),
    ...(typeof search.error === "string" ? { error: search.error } : {}),
  }),
  beforeLoad: async () => {
    const session = await getSession();
    if (session) {
      throw redirect({ to: "/onboarding" });
    }
  },
  loader: async () => getAuthStatus(),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const status = Route.useLoaderData();
  const search = Route.useSearch();
  const invalid =
    search.error === "INVALID_TOKEN" || !search.token || search.token.trim().length === 0;

  return (
    <AuthLayout
      title="Choose a new password"
      description="Set a password for your Gitzmo account. This also works for accounts that previously used GitHub sign-in."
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

      {invalid || !search.token ? (
        <p role="alert" className="status-warn">
          This reset link is invalid or expired. Request a new one from Forgot password.
        </p>
      ) : (
        <ResetPasswordForm token={search.token} disabled={!status.configured} />
      )}
    </AuthLayout>
  );
}
