/**
 * Tiny TTL-bound in-memory cache, scoped to a single Node.js function instance.
 *
 * Intended for short-lived (<60s) deduplication of expensive Supabase queries
 * inside route handlers — e.g. role lookups, dashboard counts. Each Vercel
 * Function instance keeps its own copy; Fluid Compute reuses instances across
 * concurrent requests, so warm-cache hits are common.
 *
 * NOT a distributed cache. For cross-instance caching use the
 * Cache-Control / stale-while-revalidate headers already set on dashboard
 * routes, or a Redis-backed cache.
 */

type Entry<T> = { value: T; expires: number };

const store = new Map<string, Entry<unknown>>();

const MAX_ENTRIES = 500;

/** Evict expired entries lazily — runs on miss when store grows past MAX_ENTRIES. */
function gc() {
  if (store.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of store) {
    if (v.expires <= now) store.delete(k);
  }
  // Still over budget → drop the oldest (Map preserves insertion order).
  while (store.size > MAX_ENTRIES) {
    const first = store.keys().next().value;
    if (first === undefined) break;
    store.delete(first);
  }
}

/**
 * Memoize an async loader for `ttlMs` milliseconds.
 * Concurrent callers with the same key share the in-flight promise (no thundering herd).
 */
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > now) return hit.value;

  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = (async () => {
    try {
      const value = await loader();
      store.set(key, { value, expires: Date.now() + ttlMs });
      gc();
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export function invalidate(key: string) { store.delete(key); }
export function clearCache() { store.clear(); inflight.clear(); }
