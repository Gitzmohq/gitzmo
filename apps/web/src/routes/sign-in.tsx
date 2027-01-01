import { BETA_PRIVATE_ERROR, BETA_PRIVATE_MESSAGE } from "@gitzmo/auth";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { BetaNoticeBanner } from "#/components/shell/beta-notice";
import { SignInForm } from "#/features/auth/auth-form";
import { AuthLayout } from "#/features/auth/auth-layout";
import { getAuthStatus, getSession } from "#/lib/auth.functions";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirect?: string;
    error?: string;
    error_description?: string;
    reset?: string;
  } => ({
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
    ...(typeof search.error === "string" ? { error: search.error } : {}),
    ...(typeof search.error_description === "string"
      ? { error_description: search.error_description }
      : {}),
    ...(typeof search.reset === "string" ? { reset: search.reset } : {}),
  }),
  beforeLoad: async ({ search }) => {
    const session = await getSession();
    if (session) {
      throw redirect({ to: search.redirect || "/onboarding" });
    }
  },
  loader: async () => getAuthStatus(),
  component: SignInPage,
});

function blockedMessage(error?: string, description?: string) {
  if (error === BETA_PRIVATE_ERROR || description === BETA_PRIVATE_MESSAGE) {
    return BETA_PRIVATE_MESSAGE;
  }
  if (description && /private beta/i.test(description)) {
    return description;
  }
  if (error) {
    return description || "Sign-in failed. Please try again.";
  }
  return null;
}

function SignInPage() {
  const status = Route.useLoaderData();
  const search = Route.useSearch();
  const blocked = blockedMessage(search.error, search.error_description);
  const registerSearch = search.redirect ? { redirect: search.redirect } : {};

  return (
    <AuthLayout
      title="Sign in"
      description="Use your email and password. Repository access still comes from the Gitzmo Bot GitHub App installation."
      eyebrow={status.needsSetup ? "First-run setup available" : undefined}
      footer={
        status.needsSetup ? (
          <p>
            No owner yet?{" "}
            <Link to="/register" search={registerSearch}>
              Create the owner account
            </Link>
          </p>
        ) : (
          <p>
            Invited to a workspace?{" "}
            <Link to="/register" search={registerSearch}>
              Create your account
            </Link>{" "}
            with the invited email.
          </p>
        )
      }
    >
      {status.betaNotice ? <BetaNoticeBanner /> : null}

      {search.reset === "1" ? (
        <p role="status" className="status-ok">
          Password updated. Sign in with your new password.
        </p>
      ) : null}

      {blocked ? (
        <p role="alert" className="status-warn">
          {blocked}
        </p>
      ) : null}

      {!status.configured ? (
        <p role="status" className="status-warn">
          Auth is not configured yet. Set <code>DATABASE_URL</code>, <code>BETTER_AUTH_SECRET</code>
          , and <code>BETTER_AUTH_URL</code>.
        </p>
      ) : null}

      <SignInForm callbackURL={search.redirect || "/onboarding"} disabled={!status.configured} />

      <p className="auth-secondary-links">
        <Link to="/forgot-password">Forgot password?</Link>
      </p>

      <p className="muted tiny auth-migration-note">
        Previously signed in with GitHub? Use Forgot password with the same email GitHub provided to
        set a password for this account.
      </p>
    </AuthLayout>
  );
}
