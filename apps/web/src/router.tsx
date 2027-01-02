import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { DefaultErrorComponent } from "#/components/shell/default-error";
import { DefaultNotFoundComponent } from "#/components/shell/default-not-found";
import { routeTree } from "./routeTree.gen";

const FIVE_MINUTES_MS = 5 * 60_000;
const THIRTY_MINUTES_MS = 30 * 60_000;

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    // Keep preloads warm across hover and soft navigations.
    defaultPreloadStaleTime: FIVE_MINUTES_MS,
    defaultPreloadGcTime: THIRTY_MINUTES_MS,
    // Revisit routes instantly; refresh stale loaders in the background.
    defaultStaleTime: FIVE_MINUTES_MS,
    defaultGcTime: THIRTY_MINUTES_MS,
    defaultStaleReloadMode: "background",
    // Prefer showing cached UI over a blank pending flash.
    defaultPendingMs: 250,
    defaultPendingMinMs: 0,
    defaultErrorComponent: DefaultErrorComponent,
    defaultNotFoundComponent: DefaultNotFoundComponent,
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
