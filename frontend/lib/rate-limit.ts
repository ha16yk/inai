/**
 * Rate limiter with a durable store.
 *
 * Backends, in order of preference:
 *   1. Upstash Redis, when its credentials are configured (sliding window).
 *   2. Postgres via the rate_limit_hit() function — the self-hosted default.
 *   3. An in-process Map, only when neither is reachable.
 *
 * WHY POSTGRES RATHER THAN A REDIS CONTAINER: middleware.ts runs on the Edge
 * runtime, where a TCP Redis client cannot be used. PostgREST is reachable over
 * fetch from Edge, Node and route handlers alike, so one implementation covers
 * every runtime instead of two that disagree.
 *
 * The in-process fallback is a last resort and now says so loudly. It was
 * silently the ONLY active backend in production — no Upstash credentials were
 * ever set anywhere — which meant counters reset on every cold start and were
 * never shared between instances.
 *
 * Failure mode is per call site. `failClosed: true` denies the request when the
 * store is unreachable; use it on unauthenticated write endpoints, where
 * failing open turns a database blip into an open door. Everything else fails
 * open, because a limiter outage should not lock out legitimate users.
 */

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { createServerClient } from "@supabase/ssr";
import { UNKNOWN_IP } from "@/lib/security/client-ip";

export type Spec = { limit: number; windowSec: number; failClosed?: boolean };

const REDIS_URL =
  process.env.UPSTASH_REDIS_REST_URL ?? process.env.UPSTASH_REDIS_URL ?? "";
const REDIS_TOKEN =
  process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.UPSTASH_REDIS_TOKEN ?? "";

const _redis: Redis | null =
  REDIS_URL && REDIS_TOKEN ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN }) : null;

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

// ── Postgres backend ─────────────────────────────────────────────────────────

function pgClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createServerClient(url, key, { cookies: { getAll: () => [], setAll: () => {} } });
}

async function pgCheck(key: string, spec: Spec): Promise<boolean | null> {
  const db = pgClient();
  if (!db) return null;
  const { data, error } = await db.rpc("rate_limit_hit", {
    p_key: key,
    p_limit: spec.limit,
    p_window_sec: spec.windowSec,
  });
  if (error) {
    console.error("[rate-limit] Postgres backend failed:", error.message);
    return null;
  }
  return data === true;
}

// ── In-process fallback ──────────────────────────────────────────────────────

const _memStore = new Map<string, { count: number; resetAt: number }>();
let _warnedAboutMemory = false;
let _warnedAboutUnknownClient = false;

function memCheck(key: string, spec: Spec): boolean {
  if (!_warnedAboutMemory) {
    _warnedAboutMemory = true;
    console.warn(
      "[rate-limit] falling back to an in-process store. Counters reset on every " +
        "cold start and are not shared between instances — this is NOT a real limit.",
    );
  }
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
 * Consume one slot for `identifier` under `scope`.
 * Returns true when the request may proceed, false when it should get a 429.
 */
export async function ratelimit(
  scope: string,
  identifier: string,
  spec: Spec,
): Promise<boolean> {
  // An unidentifiable client cannot be rate limited meaningfully: keying every
  // visitor to the same bucket means ordinary traffic exhausts the quota and
  // real users throttle each other. Allow instead, and say so once — the fix
  // is to run behind a proxy and set TRUST_PROXY_HEADERS=true, not to pretend
  // this is a working limit.
  if (identifier === UNKNOWN_IP || identifier.endsWith(`:${UNKNOWN_IP}`)) {
    if (!_warnedAboutUnknownClient) {
      _warnedAboutUnknownClient = true;
      console.warn(
        `[rate-limit] scope "${scope}" was asked to limit an unidentifiable client. ` +
          "IP-based limits are inactive without TRUST_PROXY_HEADERS=true behind a " +
          "trusted proxy. User-keyed limits are unaffected.",
      );
    }
    return true;
  }

  const key = `${scope}:${identifier}`;

  const limiter = getLimiter(scope, spec);
  if (limiter) {
    try {
      const { success } = await limiter.limit(identifier);
      return success;
    } catch (err) {
      console.error("[rate-limit] Upstash failed:", err);
      if (spec.failClosed) return false;
      // fall through to Postgres rather than straight to fail-open
    }
  }

  try {
    const pg = await pgCheck(key, spec);
    if (pg !== null) return pg;
  } catch (err) {
    console.error("[rate-limit] Postgres backend threw:", err);
  }

  if (spec.failClosed) return false;
  return memCheck(key, spec);
}

/** True when a durable (shared, restart-surviving) backend is in use. */
export function isDistributed(): boolean {
  return _redis !== null || pgClient() !== null;
}
