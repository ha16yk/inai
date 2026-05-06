/**
 * Distributed rate limiter — Upstash Redis (sliding window) with an
 * in-memory fallback for local dev when the env vars are not set.
 *
 * Usage:
 *   import { ratelimit } from "@/lib/rate-limit";
 *   const ok = await ratelimit("auth", ip, { limit: 10, windowSec: 60 });
 *   if (!ok) return new Response("Too many requests", { status: 429 });
 *
 * Why sliding window: classic fixed-window has a 2x burst at the boundary;
 * sliding window smooths it. @upstash/ratelimit's slidingWindow() implements
 * this efficiently in Lua on the Redis side.
 *
 * Failure mode: if the Redis call throws (network blip, quota exhausted),
 * we fail open (return true). Failing closed would lock out legitimate users
 * during a Redis outage; rate limits are a defense layer, not authn.
 */

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

type Spec = { limit: number; windowSec: number };

// Read both common env-var name conventions.
const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL ?? process.env.UPSTASH_REDIS_URL ?? "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.UPSTASH_REDIS_TOKEN ?? "";

const _redis: Redis | null =
  REDIS_URL && REDIS_TOKEN ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN }) : null;

// One Ratelimit instance per (limit, windowSec) tuple. Cached so we don't
// re-allocate the underlying Lua script wrapper on every request.
const _instances = new Map<string, Ratelimit>();

function getLimiter(scope: string, spec: Spec): Ratelimit | null {
  if (!_redis) return null;
  const key = `${scope}:${spec.limit}:${spec.windowSec}`;
  let inst = _instances.get(key);
  if (!inst) {
    inst = new Ratelimit({
      redis: _redis,
      limiter: Ratelimit.slidingWindow(spec.limit, `${spec.windowSec} s`),
      analytics: false,
      prefix: `inai:rl:${scope}`,
    });
    _instances.set(key, inst);
  }
  return inst;
}

// In-memory fallback (local dev / Redis down at boot)
const _memStore = new Map<string, { count: number; resetAt: number }>();
function memCheck(key: string, spec: Spec): boolean {
  const now = Date.now();
  const rec = _memStore.get(key);
  if (!rec || now > rec.resetAt) {
    _memStore.set(key, { count: 1, resetAt: now + spec.windowSec * 1000 });
    return true;
  }
  if (rec.count >= spec.limit) return false;
  rec.count += 1;
  return true;
}

/**
 * Check (and consume one slot from) the rate limit for `identifier` under
 * `scope`. Returns true if the request is allowed, false if it should be
 * rejected with 429.
 */
export async function ratelimit(
  scope: string,
  identifier: string,
  spec: Spec,
): Promise<boolean> {
  const limiter = getLimiter(scope, spec);
  if (!limiter) return memCheck(`${scope}:${identifier}`, spec);
  try {
    const { success } = await limiter.limit(identifier);
    return success;
  } catch {
    // Fail open on Redis errors — see header comment.
    return true;
  }
}

/** True if Upstash credentials are present (i.e. distributed limits active). */
export function isDistributed(): boolean {
  return _redis !== null;
}
