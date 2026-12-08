import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    // Keep preloads warm and avoid re-running loaders on every hover/click.
    defaultPreloadStaleTime: 30_000,
    // Fresh enough for dashboard data; stops the auth/org waterfall on each nav.
    defaultStaleTime: 30_000,
    // Prefer showing current UI briefly over a blank pending flash.
    defaultPendingMs: 200,
    defaultPendingMinMs: 0,
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
