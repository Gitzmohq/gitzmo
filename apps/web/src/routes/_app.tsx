import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getAppBootstrap } from "#/lib/app-bootstrap.functions";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const { session, organizations, betaNotice, instanceVersion } = await getAppBootstrap();
    if (!session) {
      throw redirect({
        to: "/sign-in",
        search: { redirect: location.href },
      });
    }
    if (organizations.length === 0) {
      throw redirect({ to: "/onboarding" });
    }
    return { session, organizations, betaNotice, instanceVersion };
  },
  // Auth/bootstrap is sticky for a short window so in-org navigations do not
  // re-hit get-session + list-organizations on every click.
  staleTime: 30_000,
  component: AppLayout,
});

function AppLayout() {
  return <Outlet />;
}
