import { Panel } from "@gitzmo/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { OnboardingForm } from "#/features/auth/onboarding-form";
import { getSession } from "#/lib/auth.functions";
import { listOrganizations } from "#/lib/org.functions";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: async () => {
    const session = await getSession();
    if (!session) {
      throw redirect({ to: "/sign-in", search: { redirect: undefined } });
    }
    const orgs = await listOrganizations();
    const first = orgs[0];
    if (first?.slug) {
      throw redirect({ to: "/$org/settings/general", params: { org: first.slug } });
    }
    return { user: session.user };
  },
  component: OnboardingPage,
});

function OnboardingPage() {
  const { user } = Route.useRouteContext();

  return (
    <main className="auth-shell">
      <Panel className="auth-panel" aria-labelledby="onboarding-heading">
        <p className="brand-mark">Gitzmo</p>
        <h1 id="onboarding-heading">Create your organization</h1>
        <p className="muted">
          Organizations own repos, reviews, and AI keys. You will be the owner.
        </p>
        <OnboardingForm defaultName={`${user.name}'s workspace`} />
      </Panel>
    </main>
  );
}
