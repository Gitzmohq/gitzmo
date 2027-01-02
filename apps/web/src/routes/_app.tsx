import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { OverviewSkeleton } from "#/components/shell/route-skeletons";
import { getAppBootstrap } from "#/lib/app-bootstrap.functions";
import {
  clearRouteDataCache,
  getCachedBootstrap,
  ROUTE_DATA_CACHE_TTL_MS,
  routeCacheOwnerKey,
  setCachedBootstrap,
} from "#/lib/route-data-cache";

type AppBootstrap = Awaited<ReturnType<typeof getAppBootstrap>>;

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    // Client-only memo: server always misses so requests never share shell data.
    let bootstrap = getCachedBootstrap<AppBootstrap>();
    if (!bootstrap) {
      bootstrap = await getAppBootstrap();
      const ownerKey = routeCacheOwnerKey(bootstrap.session);
      if (ownerKey) {
        setCachedBootstrap(ownerKey, bootstrap, ROUTE_DATA_CACHE_TTL_MS);
      } else {
        clearRouteDataCache();
      }
    }
    const { session, organizations, betaNotice, instanceVersion } = bootstrap;
    if (!session) {
      clearRouteDataCache();
      throw redirect({
        to: "/sign-in",
        search: { redirect: location.href },
      });
    }
    if (organizations.length === 0) {
      clearRouteDataCache();
      throw redirect({ to: "/onboarding" });
    }
    return { session, organizations, betaNotice, instanceVersion };
  },
  // Post-auth client navigations should show the app skeleton instead of a frozen auth form.
  pendingComponent: OverviewSkeleton,
  pendingMs: 0,
  pendingMinMs: 0,
  staleTime: ROUTE_DATA_CACHE_TTL_MS,
  gcTime: 30 * 60_000,
  component: AppLayout,
});

function AppLayout() {
  return <Outlet />;
}
