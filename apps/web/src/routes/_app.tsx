import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getSession } from "#/lib/auth.functions";
import { listOrganizations } from "#/lib/org.functions";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) {
      throw redirect({
        to: "/sign-in",
        search: { redirect: location.href },
      });
    }
    const organizations = await listOrganizations();
    if (organizations.length === 0) {
      throw redirect({ to: "/onboarding" });
    }
    return { session, organizations };
  },
  component: AppLayout,
});

function AppLayout() {
  return <Outlet />;
}
