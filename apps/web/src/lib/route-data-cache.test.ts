import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearRouteDataCache,
  getCachedBootstrap,
  getCachedOrganizationBySlug,
  readRouteCache,
  routeCacheOwnerKey,
  setCachedBootstrap,
  setCachedOrganizationBySlug,
  writeRouteCache,
} from "./route-data-cache";

describe("route data cache entry helpers", () => {
  it("returns values before expiry and misses afterward", () => {
    const now = 1_000_000;
    const entry = writeRouteCache({ ok: true }, 5_000, now);
    expect(readRouteCache(entry, now + 1_000)).toEqual({ ok: true });
    expect(readRouteCache(entry, now + 5_001)).toBeUndefined();
  });

  it("derives owner keys from user id then session id", () => {
    expect(routeCacheOwnerKey({ user: { id: "u1" }, session: { id: "s1" } })).toBe("user:u1");
    expect(routeCacheOwnerKey({ user: { id: "" }, session: { id: "s1" } })).toBe("session:s1");
    expect(routeCacheOwnerKey(null)).toBeNull();
  });
});

describe("route data cache SSR isolation", () => {
  afterEach(() => {
    clearRouteDataCache();
    vi.unstubAllGlobals();
  });

  it("never stores or returns data during sequential server-side requests", () => {
    // Vitest runs in Node: typeof window === "undefined" (SSR).
    expect(typeof window).toBe("undefined");

    const ownerA = "user:owner";
    const ownerB = "user:other";
    const ownerBootstrap = {
      session: {
        user: { id: "owner", name: "Owner", email: "owner@example.com" },
        session: { id: "sess-owner", token: "SECRET_OWNER_TOKEN" },
      },
      organizations: [{ id: "org1", name: "Owner Org", slug: "owner-org" }],
    };
    const otherBootstrap = {
      session: {
        user: { id: "other", name: "Other", email: "other@example.com" },
        session: { id: "sess-other", token: "SECRET_OTHER_TOKEN" },
      },
      organizations: [{ id: "org2", name: "Other Org", slug: "other-org" }],
    };

    // Request 1 (authenticated owner): set must be a no-op on the server.
    setCachedBootstrap(ownerA, ownerBootstrap);
    setCachedOrganizationBySlug(ownerA, "owner-org", { id: "org1", name: "Owner Org" });
    expect(getCachedBootstrap(ownerA)).toBeUndefined();
    expect(getCachedOrganizationBySlug(ownerA, "owner-org")).toBeUndefined();

    // Request 2 (no cookies / different user): must not see owner data.
    expect(getCachedBootstrap()).toBeUndefined();
    expect(getCachedBootstrap(ownerB)).toBeUndefined();
    expect(getCachedOrganizationBySlug(ownerB, "owner-org")).toBeUndefined();

    setCachedBootstrap(ownerB, otherBootstrap);
    expect(getCachedBootstrap(ownerA)).toBeUndefined();
    expect(getCachedBootstrap(ownerB)).toBeUndefined();
    expect(getCachedBootstrap()).toBeUndefined();
  });

  it("keys client cache by owner and clears on user change and sign-out", () => {
    vi.stubGlobal("window", {} as Window & typeof globalThis);

    const ownerA = "user:a";
    const ownerB = "user:b";
    setCachedBootstrap(ownerA, { user: "a" });
    setCachedOrganizationBySlug(ownerA, "acme", { slug: "acme" });
    expect(getCachedBootstrap(ownerA)).toEqual({ user: "a" });
    expect(getCachedOrganizationBySlug(ownerA, "acme")).toEqual({ slug: "acme" });

    // Writing as a different user clears the previous owner's entries.
    setCachedBootstrap(ownerB, { user: "b" });
    expect(getCachedBootstrap(ownerA)).toBeUndefined();
    expect(getCachedOrganizationBySlug(ownerA, "acme")).toBeUndefined();
    expect(getCachedBootstrap(ownerB)).toEqual({ user: "b" });

    clearRouteDataCache();
    expect(getCachedBootstrap(ownerB)).toBeUndefined();
    expect(getCachedBootstrap()).toBeUndefined();
  });
});
