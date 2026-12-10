import { Panel } from "@gitzmo/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BetaNoticeBanner } from "#/components/shell/beta-notice";
import { SignInActions } from "#/features/auth/sign-in-actions";
import { getAuthStatus, getSession } from "#/lib/auth.functions";
import { listOrganizations } from "#/lib/org.functions";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await getSession();
    if (!session) return;
    const orgs = await listOrganizations();
    if (orgs[0]?.slug) {
      throw redirect({ to: "/$org", params: { org: orgs[0].slug } });
    }
    throw redirect({ to: "/onboarding" });
  },
  loader: async () => getAuthStatus(),
  component: HomePage,
});

function HomePage() {
  const status = Route.useLoaderData();

  return (
    <main className="auth-shell">
      <Panel className="auth-panel" aria-labelledby="home-heading">
        <img src="/brand/gitzmo-mark.svg" alt="" width={64} height={64} />
        <p className="brand-mark">Gitzmo</p>
        <h1 id="home-heading">AI reviews for your GitHub teams</h1>
        <p className="muted">
          Sign in with GitHub, create an organization, and invite your team. Reviews, changelog, and
          MCP come next.
        </p>
        {status.betaNotice ? <BetaNoticeBanner /> : null}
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
          callbackURL="/onboarding"
          errorCallbackURL="/sign-in"
          label="Sign in with GitHub"
        />
      </Panel>
    </main>
  );
}
