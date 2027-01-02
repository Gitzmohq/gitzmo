/**
 * Post sign-in / sign-up navigation helpers.
 *
 * Historical path after a successful Better Auth email sign-in:
 *   window.location.href = "/onboarding"
 *     -> full document reload
 *     -> /onboarding beforeLoad: getSession + listOrganizations(getSession again)
 *     -> redirect /$org
 *     -> /_app beforeLoad: getAppBootstrap (getSession + listOrganizations again)
 *     -> /$org beforeLoad + overview loader
 *
 * That serial Neon round-trip chain is what left the sign-in form idle.
 * These helpers clear the per-user route cache, fetch bootstrap once, seed the
 * client cache, and pick a single client-side destination.
 */

import type { AppBootstrapData } from "./app-bootstrap";
import {
  clearRouteDataCache,
  ROUTE_DATA_CACHE_TTL_MS,
  routeCacheOwnerKey,
  setCachedBootstrap,
} from "./route-data-cache";

export const DEFAULT_POST_AUTH_CALLBACK = "/onboarding";

export type PostAuthDestination =
  | { kind: "href"; href: string }
  | { kind: "org"; org: string }
  | { kind: "onboarding" };

export type PostAuthTimings = {
  clearCacheMs: number;
  bootstrapMs: number;
  totalMs: number;
};

export type PreparePostAuthNavigationResult = {
  destination: PostAuthDestination;
  bootstrap: AppBootstrapData;
  timings: PostAuthTimings;
};

/**
 * Allow only same-app relative paths.
 * Requires a single leading `/`, rejects `//`, `/\`, backslashes, control chars,
 * and absolute / scheme-relative URLs.
 */
export function isSafeAppPath(path: string | null | undefined): path is string {
  if (!path || typeof path !== "string") return false;
  const trimmed = path.trim();
  if (trimmed.length === 0) return false;
  if (!trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return false;
  if (trimmed.includes("\\")) return false;
  if (trimmed.includes("://")) return false;
  // Reject ASCII control characters (including NUL) and DEL.
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

/**
 * Prefer an explicit redirect when it is not the default org-resolution bounce.
 * Otherwise send users with orgs straight to the first org overview.
 */
export function pickPostAuthDestination(options: {
  callbackURL?: string | null;
  organizations: Array<{ slug?: string | null }>;
  defaultCallback?: string;
}): PostAuthDestination {
  const defaultCallback = options.defaultCallback ?? DEFAULT_POST_AUTH_CALLBACK;
  const callback = options.callbackURL?.trim() || "";

  if (isSafeAppPath(callback) && callback !== defaultCallback && callback !== "/") {
    return { kind: "href", href: callback };
  }

  const firstSlug = options.organizations.find((org) => org.slug)?.slug;
  if (firstSlug) {
    return { kind: "org", org: firstSlug };
  }

  return { kind: "onboarding" };
}

/** Client-side navigate for a resolved post-auth destination. */
export async function navigatePostAuthDestination(
  navigate: (opts: never) => Promise<unknown> | unknown,
  destination: PostAuthDestination,
): Promise<void> {
  const go = navigate as (opts: {
    to?: "/$org" | "/onboarding";
    params?: { org: string };
    href?: string;
  }) => Promise<unknown> | unknown;

  if (destination.kind === "org") {
    await go({ to: "/$org", params: { org: destination.org } });
    return;
  }
  if (destination.kind === "onboarding") {
    await go({ to: "/onboarding" });
    return;
  }
  await go({ href: destination.href });
}

/**
 * Model of the legacy serial waterfall after a full page reload to /onboarding.
 * Used by tests to quantify the cost of the old path vs a single bootstrap.
 */
export async function measureLegacyPostAuthWaterfall(options: {
  roundTripMs: number;
  run: (label: string, work: () => Promise<void>) => Promise<number>;
}): Promise<{ steps: Record<string, number>; totalMs: number }> {
  const { roundTripMs, run } = options;
  const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, roundTripMs));

  const steps: Record<string, number> = {};
  const t0 = Date.now();

  // /onboarding beforeLoad
  steps.getSession_onboarding = await run("getSession_onboarding", sleep);
  // listOrganizations internally calls getSession again, then lists orgs
  steps.getSession_listOrgs = await run("getSession_listOrgs", sleep);
  steps.listOrganizations = await run("listOrganizations", sleep);
  // /_app beforeLoad getAppBootstrap
  steps.getSession_bootstrap = await run("getSession_bootstrap", sleep);
  steps.listOrganizations_bootstrap = await run("listOrganizations_bootstrap", sleep);
  // /$org beforeLoad (best case: active org already matches → getSession + getFullOrganization)
  steps.getSession_org = await run("getSession_org", sleep);
  steps.getFullOrganization = await run("getFullOrganization", sleep);

  return { steps, totalMs: Date.now() - t0 };
}

/** Model of the fixed path: one bootstrap, then org detail. */
export async function measureOptimizedPostAuthPath(options: {
  roundTripMs: number;
  run: (label: string, work: () => Promise<void>) => Promise<number>;
  parallelBootstrap?: boolean;
}): Promise<{ steps: Record<string, number>; totalMs: number }> {
  const { roundTripMs, run, parallelBootstrap = true } = options;
  const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, roundTripMs));

  const steps: Record<string, number> = {};
  const t0 = Date.now();

  if (parallelBootstrap) {
    steps.bootstrap = await run("bootstrap", async () => {
      await Promise.all([sleep(), sleep()]);
    });
  } else {
    steps.getSession_bootstrap = await run("getSession_bootstrap", sleep);
    steps.listOrganizations_bootstrap = await run("listOrganizations_bootstrap", sleep);
  }

  steps.getSession_org = await run("getSession_org", sleep);
  steps.getFullOrganization = await run("getFullOrganization", sleep);

  return { steps, totalMs: Date.now() - t0 };
}

/**
 * Clear any previous user's cached shell data (module memo + TanStack loader
 * cache), load bootstrap once, seed the client cache, and choose the
 * destination. Call after a successful sign-in or sign-up before navigate().
 */
export async function preparePostAuthNavigation(options: {
  callbackURL?: string | null;
  fetchBootstrap: () => Promise<AppBootstrapData>;
  /** Clears TanStack Router loader/match cache; pass router.invalidate. */
  invalidateRouter?: () => unknown;
  now?: () => number;
}): Promise<PreparePostAuthNavigationResult> {
  const now = options.now ?? Date.now;
  const t0 = now();

  clearRouteDataCache();
  if (options.invalidateRouter) {
    await options.invalidateRouter();
  }
  const t1 = now();

  const bootstrap = await options.fetchBootstrap();
  const t2 = now();

  const ownerKey = routeCacheOwnerKey(bootstrap.session);
  if (ownerKey) {
    setCachedBootstrap(ownerKey, bootstrap, ROUTE_DATA_CACHE_TTL_MS);
  } else {
    clearRouteDataCache();
  }

  const destination = pickPostAuthDestination({
    callbackURL: options.callbackURL,
    organizations: bootstrap.organizations,
  });

  return {
    destination,
    bootstrap,
    timings: {
      clearCacheMs: t1 - t0,
      bootstrapMs: t2 - t1,
      totalMs: t2 - t0,
    },
  };
}
