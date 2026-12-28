import { Panel } from "@gitzmo/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { FeatureShowcase } from "#/components/landing/feature-showcase";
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
    <main className="landing-shell">
      <section className="landing-hero" aria-labelledby="home-heading">
        <div className="landing-hero-glow" aria-hidden="true" />
        <div className="landing-hero-inner">
          <Panel className="landing-hero-panel" aria-labelledby="home-heading">
            <img src="/brand/gitzmo-mark.svg" alt="" width={72} height={72} />
            <p className="brand-mark">Gitzmo</p>
            <h1 id="home-heading">Visualize your GitHub teams</h1>
            <p className="muted landing-hero-lead">
              Open-source GitHub App for BYOK AI PR reviews, evidence-gated Bug Detection with
              /llms.txt agent docs, a customizable Overview dashboard, modular repo insights, Code
              City, blast-radius analysis, and an authenticated MCP server for coding agents.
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
            <div className="landing-hero-actions">
              <SignInActions
                configured={status.configured}
                githubOAuth={status.githubOAuth}
                callbackURL="/onboarding"
                errorCallbackURL="/sign-in"
                label="Sign in with GitHub"
              />
              <a
                className="sdk-button secondary landing-docs-link"
                href="https://github.com/Gitzmohq/gitzmo"
              >
                Self-host docs
              </a>
            </div>
          </Panel>

          <figure className="landing-hero-shot">
            <img
              src="/screenshots/code-city-3d.png"
              alt="Gitzmo Code City 3D visualization of a repository as buildings and districts"
              width={1440}
              height={900}
              decoding="async"
            />
          </figure>
        </div>
      </section>

      <FeatureShowcase />

      <section className="landing-modules" aria-labelledby="landing-modules-heading">
        <div className="landing-section-intro">
          <h2 id="landing-modules-heading">Modular by design</h2>
          <p className="muted">
            Toggle features with the interactive CLI. Disabled modules stay out of nav, tabs, and
            worker handlers.
          </p>
        </div>
        <ul className="landing-module-grid">
          <li>
            <strong>analytics</strong>
            <span className="muted">Workflow bottlenecks and momentum</span>
          </li>
          <li>
            <strong>timeline</strong>
            <span className="muted">Cross-repo merged PR explorer</span>
          </li>
          <li>
            <strong>code-index</strong>
            <span className="muted">Shared indexer for maps and impact</span>
          </li>
          <li>
            <strong>map</strong>
            <span className="muted">Dependency and architecture views</span>
          </li>
          <li>
            <strong>impact</strong>
            <span className="muted">PR blast-radius analysis</span>
          </li>
          <li>
            <strong>modularity</strong>
            <span className="muted">2D community graph</span>
          </li>
          <li>
            <strong>city</strong>
            <span className="muted">3D Code City</span>
          </li>
          <li>
            <strong>explain</strong>
            <span className="muted">BYOK AI explanations</span>
          </li>
          <li>
            <strong>bug-detection</strong>
            <span className="muted">Evidence-gated Bugs + /llms.txt</span>
          </li>
          <li>
            <strong>mcp</strong>
            <span className="muted">Authenticated MCP tools</span>
          </li>
        </ul>
        <pre className="landing-cli">
          <code>{`pnpm gitzmo setup
pnpm features --features map,impact,city,explain,bug-detection,mcp -y`}</code>
        </pre>
      </section>

      <section className="landing-footer-cta" aria-labelledby="landing-footer-heading">
        <h2 id="landing-footer-heading">Bring your own AI key</h2>
        <p className="muted">
          Reviews, Explain, Bug Detection scans, and impact-aware prompts use the org key you
          configure. Self-host first.
        </p>
        <SignInActions
          configured={status.configured}
          githubOAuth={status.githubOAuth}
          callbackURL="/onboarding"
          errorCallbackURL="/sign-in"
          label="Get started"
        />
      </section>
    </main>
  );
}
