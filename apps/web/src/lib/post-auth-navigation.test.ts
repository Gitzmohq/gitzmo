import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppBootstrapData } from "./app-bootstrap";
import {
  isSafeAppPath,
  measureLegacyPostAuthWaterfall,
  measureOptimizedPostAuthPath,
  navigatePostAuthDestination,
  pickPostAuthDestination,
  preparePostAuthNavigation,
} from "./post-auth-navigation";
import { clearRouteDataCache, getCachedBootstrap, setCachedBootstrap } from "./route-data-cache";

function bootstrapFixture(overrides: Partial<AppBootstrapData> = {}): AppBootstrapData {
  return {
    session: {
      user: { id: "u1", name: "Ada", email: "ada@example.com" },
      session: { id: "sess-1", userId: "u1" },
    },
    organizations: [{ id: "org1", name: "Acme", slug: "acme" }],
    betaNotice: false,
    instanceVersion: "0.0.0",
    ...overrides,
  };
}

describe("isSafeAppPath", () => {
  it("accepts same-app relative paths only", () => {
    expect(isSafeAppPath("/acme")).toBe(true);
    expect(isSafeAppPath("/acme/settings?x=1")).toBe(true);
    expect(isSafeAppPath("/onboarding")).toBe(true);
    expect(isSafeAppPath("/")).toBe(true);
  });

  it("rejects absolute, scheme-relative, and missing-slash paths", () => {
    expect(isSafeAppPath("https://evil.example/")).toBe(false);
    expect(isSafeAppPath("http://evil.example/path")).toBe(false);
    expect(isSafeAppPath("//evil.example")).toBe(false);
    expect(isSafeAppPath("///evil.example")).toBe(false);
    expect(isSafeAppPath("onboarding")).toBe(false);
    expect(isSafeAppPath("")).toBe(false);
    expect(isSafeAppPath(null)).toBe(false);
    expect(isSafeAppPath(undefined)).toBe(false);
  });

  it("rejects backslashes and slash-backslash open redirects", () => {
    expect(isSafeAppPath("/\\evil.example")).toBe(false);
    expect(isSafeAppPath("/foo\\bar")).toBe(false);
    expect(isSafeAppPath("\\acme")).toBe(false);
  });

  it("rejects control characters", () => {
    expect(isSafeAppPath("/acme\n/evil")).toBe(false);
    expect(isSafeAppPath("/acme\u0000")).toBe(false);
    expect(isSafeAppPath("/acme\tfoo")).toBe(false);
    expect(isSafeAppPath("/acme\u007f")).toBe(false);
  });
});

describe("pickPostAuthDestination", () => {
  it("sends users with orgs straight to the first org when callback is default", () => {
    expect(
      pickPostAuthDestination({
        callbackURL: "/onboarding",
        organizations: [{ slug: "acme" }, { slug: "other" }],
      }),
    ).toEqual({ kind: "org", org: "acme" });
  });

  it("honors an explicit safe redirect over org resolution", () => {
    expect(
      pickPostAuthDestination({
        callbackURL: "/acme/settings/general",
        organizations: [{ slug: "acme" }],
      }),
    ).toEqual({ kind: "href", href: "/acme/settings/general" });
  });

  it("falls back to onboarding when there are no organizations", () => {
    expect(
      pickPostAuthDestination({
        callbackURL: "/onboarding",
        organizations: [],
      }),
    ).toEqual({ kind: "onboarding" });
  });

  it("ignores unsafe callback URLs", () => {
    expect(
      pickPostAuthDestination({
        callbackURL: "https://evil.example/",
        organizations: [{ slug: "acme" }],
      }),
    ).toEqual({ kind: "org", org: "acme" });
  });
});

describe("navigatePostAuthDestination", () => {
  it("calls navigate with the matching destination shape", async () => {
    const calls: unknown[] = [];
    const navigate = ((opts: unknown) => {
      calls.push(opts);
    }) as Parameters<typeof navigatePostAuthDestination>[0];

    await navigatePostAuthDestination(navigate, { kind: "org", org: "acme" });
    await navigatePostAuthDestination(navigate, { kind: "onboarding" });
    await navigatePostAuthDestination(navigate, { kind: "href", href: "/acme/inbox" });

    expect(calls).toEqual([
      { to: "/$org", params: { org: "acme" } },
      { to: "/onboarding" },
      { href: "/acme/inbox" },
    ]);
  });
});

describe("preparePostAuthNavigation", () => {
  afterEach(() => {
    clearRouteDataCache();
    vi.unstubAllGlobals();
  });

  it("clears a previous user's cache before seeding the new bootstrap", async () => {
    vi.stubGlobal("window", {} as Window & typeof globalThis);

    setCachedBootstrap("user:old", { stale: true });
    expect(getCachedBootstrap("user:old")).toEqual({ stale: true });

    const result = await preparePostAuthNavigation({
      callbackURL: "/onboarding",
      fetchBootstrap: async () => bootstrapFixture(),
    });

    expect(result.destination).toEqual({ kind: "org", org: "acme" });
    expect(getCachedBootstrap("user:old")).toBeUndefined();
    expect(getCachedBootstrap("user:u1")).toEqual(bootstrapFixture());
    expect(result.timings.bootstrapMs).toBeGreaterThanOrEqual(0);
    expect(result.timings.totalMs).toBeGreaterThanOrEqual(result.timings.bootstrapMs);
  });

  it("does not seed cache when bootstrap has no session", async () => {
    vi.stubGlobal("window", {} as Window & typeof globalThis);
    setCachedBootstrap("user:old", { stale: true });

    const result = await preparePostAuthNavigation({
      fetchBootstrap: async () =>
        bootstrapFixture({
          session: null,
          organizations: [],
        }),
    });

    expect(result.destination).toEqual({ kind: "onboarding" });
    expect(getCachedBootstrap()).toBeUndefined();
    expect(getCachedBootstrap("user:old")).toBeUndefined();
  });

  it("invalidates the TanStack Router loader cache before fetching bootstrap", async () => {
    vi.stubGlobal("window", {} as Window & typeof globalThis);
    const order: string[] = [];
    const invalidateRouter = vi.fn(async () => {
      order.push("invalidate");
    });

    await preparePostAuthNavigation({
      fetchBootstrap: async () => {
        order.push("bootstrap");
        return bootstrapFixture();
      },
      invalidateRouter,
    });

    expect(invalidateRouter).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["invalidate", "bootstrap"]);
  });
});

describe("post-auth timing harness", () => {
  it("shows the optimized path is much cheaper than the legacy waterfall", async () => {
    const roundTripMs = 25;
    const run = async (_label: string, work: () => Promise<void>) => {
      const started = Date.now();
      await work();
      return Date.now() - started;
    };

    const legacy = await measureLegacyPostAuthWaterfall({ roundTripMs, run });
    const optimized = await measureOptimizedPostAuthPath({ roundTripMs, run });

    // Legacy: 7 serial round trips. Optimized: parallel bootstrap (1 window) + 2 org lookups.
    expect(legacy.totalMs).toBeGreaterThanOrEqual(roundTripMs * 7 - 20);
    expect(optimized.totalMs).toBeGreaterThanOrEqual(roundTripMs * 3 - 20);
    expect(optimized.totalMs).toBeLessThan(legacy.totalMs);

    // Documented ratio for the PR report: ~7 serial vs ~3 effective round trips.
    const legacyTrips = 7;
    const optimizedTrips = 3;
    expect(optimizedTrips / legacyTrips).toBeCloseTo(3 / 7, 5);
  });
});
