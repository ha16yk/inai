/**
 * Local Supabase access-token verification.
 *
 * gotrue's GET /user costs ~100ms per call, and until now every authenticated
 * request paid it two or three times (middleware, then the route guard, then
 * a layout guard). Verifying the signature locally costs well under a
 * millisecond and works in both the Edge runtime (middleware) and Node
 * (route handlers) via Web Crypto.
 *
 * Two signing schemes exist in the wild and both are supported:
 *  - ES256/RS256 (asymmetric, the current Supabase default — the local CLI
 *    stack signs with ES256): verified against the project's JWKS endpoint,
 *    fetched once per process and cached for 10 minutes, refetched once on
 *    an unknown `kid` to survive key rotation.
 *  - HS256 (legacy projects): verified with SUPABASE_JWT_SECRET.
 *
 * Trade-off, stated plainly: a locally verified token cannot know about
 * server-side revocation, so a signed-out user's access token keeps passing
 * until it expires (jwt_expiry, 1 hour). Role checks are unaffected — they
 * always come from profiles.role in the database. Callers that need refresh
 * semantics (an expired token with a live refresh token) must fall back to
 * supabase.auth.getUser(), which is exactly what the middleware does.
 */

export interface VerifiedSession {
  userId: string;
  email: string | null;
  /** Seconds since epoch. */
  exp: number;
}

interface CookiePair {
  name: string;
  value: string;
}

interface Jwk {
  kty: string;
  kid?: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
}

function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Reassemble the @supabase/ssr auth cookie. The session JSON is stored as
 * `base64-<base64url>` and split into `sb-*-auth-token.0`, `.1`, … chunks
 * when it exceeds the per-cookie size limit.
 */
export function accessTokenFromCookies(cookies: CookiePair[]): string | null {
  const chunks = cookies
    .filter((c) => /^sb-[^=]*-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => {
      const ai = Number(a.name.match(/\.(\d+)$/)?.[1] ?? -1);
      const bi = Number(b.name.match(/\.(\d+)$/)?.[1] ?? -1);
      return ai - bi;
    });
  if (chunks.length === 0) return null;

  const joined = chunks.map((c) => c.value).join("");
  try {
    const json = joined.startsWith("base64-")
      ? new TextDecoder().decode(base64UrlDecode(joined.slice("base64-".length)))
      : decodeURIComponent(joined);
    const session = JSON.parse(json) as { access_token?: string };
    return session.access_token ?? null;
  } catch {
    return null;
  }
}

// ── key caches (module-level: shared across requests within a process) ───────

let hmacCache: { secret: string; key: CryptoKey } | null = null;

async function hmacKey(secret: string): Promise<CryptoKey> {
  if (hmacCache?.secret === secret) return hmacCache.key;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  hmacCache = { secret, key };
  return key;
}

const JWKS_TTL_MS = 10 * 60_000;
/**
 * Minimum gap between outbound JWKS fetches. Without it, a token bearing an
 * unknown `kid` misses the cache, refetches, misses again, and refetches on
 * the NEXT request too — forever. That is reachable with no session at all
 * (any client can set an auth cookie), on any path, outside the rate limiter:
 * one crafted request became one outbound request to our own auth server.
 * Key rotation still resolves within this window.
 */
const JWKS_REFETCH_COOLDOWN_MS = 30_000;

let jwksCache: { url: string; keys: Jwk[]; fetchedAt: number } | null = null;
/** Set on every fetch ATTEMPT, success or failure — failures must not amplify. */
let jwksLastAttempt = 0;

async function fetchJwks(url: string): Promise<Jwk[]> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`jwks ${res.status}`);
  const body = (await res.json()) as { keys?: Jwk[] };
  return body.keys ?? [];
}

async function findJwk(kid: string | undefined): Promise<Jwk | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  const url = `${base}/auth/v1/.well-known/jwks.json`;

  const pick = (keys: Jwk[]) => keys.find((k) => !kid || k.kid === kid) ?? null;

  const fresh = jwksCache && jwksCache.url === url && Date.now() - jwksCache.fetchedAt < JWKS_TTL_MS;
  if (fresh) {
    const hit = pick(jwksCache!.keys);
    if (hit) return hit;
  }

  // Cache miss, stale cache, or unknown kid. Refetch at most once per cooldown
  // — an unknown kid is far more often a forged token than a rotated key.
  if (Date.now() - jwksLastAttempt < JWKS_REFETCH_COOLDOWN_MS) return null;
  jwksLastAttempt = Date.now();

  try {
    const keys = await fetchJwks(url);
    jwksCache = { url, keys, fetchedAt: Date.now() };
    return pick(keys);
  } catch {
    return null;
  }
}

/** Test seam: drop cached keys and the cooldown between cases. */
export function __resetJwksCacheForTests() {
  jwksCache = null;
  jwksLastAttempt = 0;
}

async function verifySignature(
  alg: string,
  kid: string | undefined,
  signingInput: Uint8Array<ArrayBuffer>,
  signature: Uint8Array<ArrayBuffer>,
): Promise<boolean> {
  if (alg === "HS256") {
    const secret = process.env.SUPABASE_JWT_SECRET;
    if (!secret) return false;
    return crypto.subtle.verify("HMAC", await hmacKey(secret), signature, signingInput);
  }

  if (alg === "ES256" || alg === "RS256") {
    const jwk = await findJwk(kid);
    if (!jwk) return false;
    try {
      if (alg === "ES256") {
        const key = await crypto.subtle.importKey(
          "jwk",
          jwk as JsonWebKey,
          { name: "ECDSA", namedCurve: "P-256" },
          false,
          ["verify"],
        );
        // JWS ES256 signatures are raw r||s — the exact format subtle expects.
        return crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, signature, signingInput);
      }
      const key = await crypto.subtle.importKey(
        "jwk",
        jwk as JsonWebKey,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"],
      );
      return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signingInput);
    } catch {
      return false;
    }
  }

  // Anything else — especially "none" — must never verify.
  return false;
}

/**
 * Verify a Supabase JWT: signature, expiry, audience. Returns null on ANY
 * doubt — the caller decides whether null means 401 or a getUser() fallback.
 * Never throws.
 */
export async function verifyAccessToken(token: string | null): Promise<VerifiedSession | null> {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0]))) as {
      alg?: string;
      kid?: string;
    };
    if (!header.alg) return null;

    const valid = await verifySignature(
      header.alg,
      header.kid,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`) as Uint8Array<ArrayBuffer>,
      base64UrlDecode(parts[2]),
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1]))) as {
      sub?: string;
      aud?: string | string[];
      exp?: number;
      email?: string;
    };

    if (!payload.sub || typeof payload.exp !== "number") return null;
    // 30s of skew tolerance, same as gotrue's own leeway.
    if (payload.exp <= Date.now() / 1000 - 30) return null;
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.includes("authenticated")) return null;

    return { userId: payload.sub, email: payload.email ?? null, exp: payload.exp };
  } catch {
    return null;
  }
}

/** Convenience: cookie jar → verified session, in one step. */
export async function verifySessionFromCookies(
  cookies: CookiePair[],
): Promise<VerifiedSession | null> {
  return verifyAccessToken(accessTokenFromCookies(cookies));
}
