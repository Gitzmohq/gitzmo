/**
 * Client-side memo for expensive shell beforeLoad server calls.
 * TanStack Router re-runs beforeLoad for retained parents on every navigation,
 * so without this cache every click pays for session + org resolution again.
 */

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const DEFAULT_TTL_MS = 5 * 60_000;

const bootstrapCache: { entry: CacheEntry<unknown> | null } = { entry: null };
const orgBySlugCache = new Map<string, CacheEntry<unknown>>();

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

export function getCachedBootstrap<T>(): T | undefined {
  return readRouteCache(bootstrapCache.entry as CacheEntry<T> | null);
}

export function setCachedBootstrap<T>(value: T, ttlMs = DEFAULT_TTL_MS): void {
  bootstrapCache.entry = writeRouteCache(value, ttlMs);
}

export function getCachedOrganizationBySlug<T>(slug: string): T | undefined {
  return readRouteCache(orgBySlugCache.get(slug) as CacheEntry<T> | undefined);
}

export function setCachedOrganizationBySlug<T>(
  slug: string,
  value: T,
  ttlMs = DEFAULT_TTL_MS,
): void {
  orgBySlugCache.set(slug, writeRouteCache(value, ttlMs));
}

export function invalidateOrganizationCache(slug?: string): void {
  if (slug) orgBySlugCache.delete(slug);
  else orgBySlugCache.clear();
  bootstrapCache.entry = null;
}

export const ROUTE_DATA_CACHE_TTL_MS = DEFAULT_TTL_MS;
