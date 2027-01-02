import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getAppBootstrap } from "#/lib/app-bootstrap.functions";
import {
  getCachedBootstrap,
  ROUTE_DATA_CACHE_TTL_MS,
  setCachedBootstrap,
} from "#/lib/route-data-cache";

type AppBootstrap = Awaited<ReturnType<typeof getAppBootstrap>>;

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    // Router re-runs beforeLoad for retained parents; memoize to keep nav instant.
    let bootstrap = getCachedBootstrap<AppBootstrap>();
    if (!bootstrap) {
      bootstrap = await getAppBootstrap();
      setCachedBootstrap(bootstrap, ROUTE_DATA_CACHE_TTL_MS);
    }
    const { session, organizations, betaNotice, instanceVersion } = bootstrap;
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
  staleTime: ROUTE_DATA_CACHE_TTL_MS,
  gcTime: 30 * 60_000,
  component: AppLayout,
});

function AppLayout() {
  return <Outlet />;
}
