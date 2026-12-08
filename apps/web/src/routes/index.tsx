import { Panel } from "@gitzmo/ui";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { getSession } from "#/lib/auth.functions";
import { listOrganizations } from "#/lib/org.functions";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await getSession();
    if (!session) return;
    const orgs = await listOrganizations();
    if (orgs[0]?.slug) {
      throw redirect({ to: "/$org/settings/general", params: { org: orgs[0].slug } });
    }
    throw redirect({ to: "/onboarding" });
  },
  component: HomePage,
});

function HomePage() {
  return (
    <main className="auth-shell">
      <Panel className="auth-panel" aria-labelledby="home-heading">
        <img src="/brand/gitzmo-teal.svg" alt="" width={64} height={64} />
        <p className="brand-mark">Gitzmo</p>
        <h1 id="home-heading">AI reviews for your GitHub teams</h1>
        <p className="muted">
          Sign in with GitHub, create an organization, and invite your team. Reviews, changelog, and
          MCP come next.
        </p>
        <Link to="/sign-in" search={{ redirect: undefined }} className="sdk-button auth-cta">
          Sign in with GitHub
        </Link>
      </Panel>
    </main>
  );
}
