import { Panel } from "@gitzmo/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { SignInActions } from "#/features/auth/sign-in-actions";
import { getAuthStatus, getSession } from "#/lib/auth.functions";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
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

function SignInPage() {
  const status = Route.useLoaderData();
  const search = Route.useSearch();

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
          label="Sign in with GitHub"
        />
      </Panel>
    </main>
  );
}
