import { Panel } from "@gitzmo/ui";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { OnboardingForm } from "#/features/auth/onboarding-form";
import { getAppBootstrap } from "#/lib/app-bootstrap.functions";
import { getOnboardingContext } from "#/lib/onboarding.functions";
import {
  clearRouteDataCache,
  ROUTE_DATA_CACHE_TTL_MS,
  routeCacheOwnerKey,
  setCachedBootstrap,
} from "#/lib/route-data-cache";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: async () => {
    // Single bootstrap round trip replaces getSession + listOrganizations waterfall.
    const bootstrap = await getAppBootstrap();
    const ownerKey = routeCacheOwnerKey(bootstrap.session);
    if (ownerKey) {
      setCachedBootstrap(ownerKey, bootstrap, ROUTE_DATA_CACHE_TTL_MS);
    } else {
      clearRouteDataCache();
    }

    if (!bootstrap.session) {
      throw redirect({ to: "/sign-in", search: { redirect: undefined } });
    }
    const first = bootstrap.organizations[0];
    if (first?.slug) {
      throw redirect({ to: "/$org", params: { org: first.slug } });
    }
    return { user: bootstrap.session.user };
  },
  loader: async () => getOnboardingContext(),
  component: OnboardingPage,
});

function OnboardingPage() {
  const { user } = Route.useRouteContext();
  const context = Route.useLoaderData();

  const title = context.canCreateOrganization
    ? "Create your organization"
    : context.invitations.length > 0
      ? "Accept an invitation"
      : "Waiting for an invitation";

  const description = context.canCreateOrganization
    ? "Organizations own repos, reviews, and AI keys. You will be the owner."
    : context.invitations.length > 0
      ? "Join an existing organization with a pending invitation for your email."
      : "You are signed in, but this instance has no organization for you yet.";

  return (
    <main className="auth-shell">
      <Panel className="auth-panel" aria-labelledby="onboarding-heading">
        <p className="brand-mark">Gitzmo</p>
        <h1 id="onboarding-heading">{title}</h1>
        <p className="muted">{description}</p>
        <OnboardingForm
          defaultName={`${user.name}'s workspace`}
          canCreateOrganization={context.canCreateOrganization}
          selfHost={context.selfHost}
          invitations={context.invitations}
        />
      </Panel>
    </main>
  );
}
