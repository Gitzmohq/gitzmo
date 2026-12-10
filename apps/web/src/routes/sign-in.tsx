import { BETA_PRIVATE_ERROR, BETA_PRIVATE_MESSAGE } from "@gitzmo/auth";
import { Panel } from "@gitzmo/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BetaNoticeBanner } from "#/components/shell/beta-notice";
import { SignInActions } from "#/features/auth/sign-in-actions";
import { getAuthStatus, getSession } from "#/lib/auth.functions";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    redirect?: string;
    error?: string;
    error_description?: string;
  } => ({
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
    ...(typeof search.error === "string" ? { error: search.error } : {}),
    ...(typeof search.error_description === "string"
      ? { error_description: search.error_description }
      : {}),
  }),
  beforeLoad: async () => {
    const session = await getSession();
    if (session) {
      throw redirect({ to: "/onboarding" });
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
  if (error === "email_not_found") {
    return "GitHub did not return an email. Ensure the app has Email addresses (read) permission.";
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

  return (
    <main className="auth-shell">
      <Panel className="auth-panel" aria-labelledby="sign-in-heading">
        <img src="/brand/gitzmo-mark.svg" alt="" width={56} height={56} />
        <p className="brand-mark">Gitzmo</p>
        <h1 id="sign-in-heading">Sign in</h1>
        <p className="muted">
          Use GitHub to identify yourself. Repository access comes from the Gitzmo Bot app
          installation later — this sign-in only requests identity scopes.
        </p>

        {status.betaNotice ? <BetaNoticeBanner /> : null}

        {blocked ? (
          <p role="alert" className="status-warn">
            {blocked}
          </p>
        ) : null}

        {!status.configured ? (
          <p role="status" className="status-warn">
            Auth is not configured yet. Set <code>DATABASE_URL</code>,{" "}
            <code>BETTER_AUTH_SECRET</code>, and <code>BETTER_AUTH_URL</code>.
          </p>
        ) : null}

        {status.configured && !status.githubOAuth ? (
          <p role="status" className="status-warn">
            GitHub OAuth is not ready. Set <code>GITHUB_CLIENT_ID</code> and{" "}
            <code>GITHUB_CLIENT_SECRET</code> for the Gitzmo Bot app.
          </p>
        ) : null}

        <SignInActions
          configured={status.configured}
          githubOAuth={status.githubOAuth}
          callbackURL={search.redirect || "/onboarding"}
          errorCallbackURL="/sign-in"
          label="Sign in with GitHub"
        />
      </Panel>
    </main>
  );
}
