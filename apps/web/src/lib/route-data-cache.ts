/**
 * Client-side memo for expensive shell beforeLoad server calls.
 * TanStack Router re-runs beforeLoad for retained parents on every navigation,
 * so without this cache every click pays for session + org resolution again.
 *
 * CRITICAL: This must never hold per-user data on the server. During SSR the
 * Node process is shared across requests, so every get is a miss and every set
 * is a no-op when `typeof window === "undefined"`.
 */

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

type ClientCacheState = {
  /** Last authenticated owner that wrote to the cache (user or session id). */
  ownerKey: string | null;
  bootstrap: CacheEntry<unknown> | null;
  orgBySlug: Map<string, CacheEntry<unknown>>;
};

const DEFAULT_TTL_MS = 5 * 60_000;

/** Mutable cache exists only after the first client-side access. */
let clientCache: ClientCacheState | null = null;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function getClientCache(): ClientCacheState | null {
  if (!isBrowser()) return null;
  if (!clientCache) {
    clientCache = {
      ownerKey: null,
      bootstrap: null,
      orgBySlug: new Map(),
    };
  }
  return clientCache;
}

export function readRouteCache<T>(
  entry: CacheEntry<T> | null | undefined,
  now = Date.now(),
): T | undefined {
  if (!entry) return undefined;
  if (entry.expiresAt <= now) return undefined;
  return entry.value;
}

export function writeRouteCache<T>(
  value: T,
  ttlMs = DEFAULT_TTL_MS,
  now = Date.now(),
): CacheEntry<T> {
  return { value, expiresAt: now + ttlMs };
}

/** Derive a stable cache owner key from a session-like object. */
export function routeCacheOwnerKey(
  session:
    | {
        user?: { id?: string | null } | null;
        session?: { id?: string | null } | null;
      }
    | null
    | undefined,
): string | null {
  const userId = session?.user?.id;
  if (typeof userId === "string" && userId.length > 0) return `user:${userId}`;
  const sessionId = session?.session?.id;
  if (typeof sessionId === "string" && sessionId.length > 0) return `session:${sessionId}`;
  return null;
}

function ensureOwner(cache: ClientCacheState, ownerKey: string): void {
  if (cache.ownerKey && cache.ownerKey !== ownerKey) {
    cache.bootstrap = null;
    cache.orgBySlug.clear();
  }
  cache.ownerKey = ownerKey;
}

/** Drop all cached shell data (call on sign-out and user change). */
export function clearRouteDataCache(): void {
  if (clientCache) {
    clientCache.ownerKey = null;
    clientCache.bootstrap = null;
    clientCache.orgBySlug.clear();
  }
  clientCache = null;
}

export function getCachedBootstrap<T>(ownerKey?: string | null): T | undefined {
  const cache = getClientCache();
  if (!cache) return undefined;
  if (ownerKey) {
    if (cache.ownerKey !== ownerKey) return undefined;
  } else if (!cache.ownerKey) {
    return undefined;
  }
  return readRouteCache(cache.bootstrap as CacheEntry<T> | null);
}

export function setCachedBootstrap<T>(ownerKey: string, value: T, ttlMs = DEFAULT_TTL_MS): void {
  const cache = getClientCache();
  if (!cache) return;
  if (!ownerKey) return;
  ensureOwner(cache, ownerKey);
  cache.bootstrap = writeRouteCache(value, ttlMs);
}

export function getCachedOrganizationBySlug<T>(ownerKey: string, slug: string): T | undefined {
  const cache = getClientCache();
  if (!cache) return undefined;
  if (!ownerKey || cache.ownerKey !== ownerKey) return undefined;
  return readRouteCache(cache.orgBySlug.get(slug) as CacheEntry<T> | undefined);
}

export function setCachedOrganizationBySlug<T>(
  ownerKey: string,
  slug: string,
  value: T,
  ttlMs = DEFAULT_TTL_MS,
): void {
  const cache = getClientCache();
  if (!cache) return;
  if (!ownerKey) return;
  ensureOwner(cache, ownerKey);
  cache.orgBySlug.set(slug, writeRouteCache(value, ttlMs));
}

export function invalidateOrganizationCache(slug?: string): void {
  const cache = getClientCache();
  if (!cache) return;
  if (slug) cache.orgBySlug.delete(slug);
  else cache.orgBySlug.clear();
  cache.bootstrap = null;
}

export const ROUTE_DATA_CACHE_TTL_MS = DEFAULT_TTL_MS;
