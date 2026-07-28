/**
 * The client's IP, for rate-limit keys and abuse controls.
 *
 * `x-forwarded-for` is set by the client unless a proxy overwrites it. Trusting
 * it unconditionally — which every call site used to do — means an attacker
 * rotates the header and gets a fresh quota on every request, so every IP-keyed
 * limit in the app was decorative.
 *
 * Set TRUST_PROXY_HEADERS=true only where a proxy you control rewrites the
 * header (Vercel does). Anywhere else it must stay unset.
 */

const TRUST_PROXY = process.env.TRUST_PROXY_HEADERS === "true";

const UNKNOWN = "unknown";

interface HeaderBag {
  get(name: string): string | null;
}

export function clientIp(req: { headers: HeaderBag }): string {
  if (TRUST_PROXY) {
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) {
      const first = fwd.split(",")[0]?.trim();
      if (first) return first;
    }
    const real = req.headers.get("x-real-ip");
    if (real) return real.trim();
  }
  // Untrusted environment. Deliberately NOT falling back to the spoofable
  // header — a limit keyed on attacker-controlled input is worse than none.
  // Callers must treat this value as "cannot identify the client"; see
  // UNKNOWN_IP and lib/rate-limit.ts.
  return UNKNOWN;
}

/**
 * Sentinel meaning "the client could not be identified". Rate limiting on this
 * value would put every visitor in one shared bucket, where ordinary traffic
 * exhausts the quota and users throttle each other — so the limiter treats it
 * as unidentifiable and allows the request instead.
 *
 * The practical consequence: IP-based limits only function behind a proxy that
 * rewrites x-forwarded-for, with TRUST_PROXY_HEADERS=true. Limits keyed on a
 * user id (admin, developer and upload routes) work regardless.
 */
export const UNKNOWN_IP = "unknown";

/**
 * Prefer the authenticated user over the network address. A user id cannot be
 * forged and does not collide behind NAT, so it is the better key wherever a
 * session exists.
 */
export function rateLimitKey(req: { headers: HeaderBag }, userId?: string | null): string {
  return userId ? `u:${userId}` : `ip:${clientIp(req)}`;
}
