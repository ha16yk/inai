import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ratelimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/security/client-ip";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

// Layer 2 — Distributed rate limiting via Upstash Redis (sliding window).
// Falls back to per-instance memory if UPSTASH_REDIS_REST_URL is unset
// (local dev). See lib/rate-limit.ts.

// ── Role lookup (service role bypasses RLS) ──────────────────────────────────
// Deliberately UNCACHED. This one query answers both "what may this user do"
// and "does this account still exist", and the second question cannot be
// answered from a stale cache: a 60s cache meant a deleted account kept a
// live session for up to a minute. It costs ~5ms against Postgres, only on
// authenticated requests — the gotrue call it replaced cost ~100ms on every
// request, so this is still ~20x cheaper than what was here before.
type RoleLookup =
  | { status: "ok"; role: string | null }
  /** The query succeeded and the profile row does not exist — deleted user. */
  | { status: "missing" }
  /** The lookup itself failed; says nothing about the user. */
  | { status: "error" };

async function getUserRole(userId: string): Promise<RoleLookup> {
  try {
    const serviceClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => [], setAll: () => {} } },
    );
    const { data, error } = await serviceClient
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .maybeSingle();

    // "no row" and "the query blew up" must not collapse into the same null:
    // one means the account is gone, the other means the database hiccuped,
    // and signing users out on a hiccup would be its own outage.
    if (error) return { status: "error" };

    return data ? { status: "ok", role: data.role ?? null } : { status: "missing" };
  } catch {
    return { status: "error" };
  }
}

/** The role for gate decisions; a failed lookup must not read as a role. */
function roleOf(lookup: RoleLookup): string | null {
  return lookup.status === "ok" ? lookup.role : null;
}

/**
 * A locally verified JWT proves the token was signed and is unexpired — it
 * cannot know the account was deleted, which gotrue's getUser() used to catch.
 * The profiles row is the durable signal (ON DELETE CASCADE from auth.users),
 * so a verified token with no profile means: drop the session here.
 */
function signOutResponse(request: NextRequest, destination: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = destination;
  url.search = "";
  const response = NextResponse.redirect(url);
  for (const cookie of request.cookies.getAll()) {
    if (/^sb-[^=]*-auth-token(\.\d+)?$/.test(cookie.name)) {
      response.cookies.set(cookie.name, "", { maxAge: 0, path: "/" });
    }
  }
  return response;
}
// ─────────────────────────────────────────────────────────────────────────────

// Layer 31 — Block obviously malicious path patterns before any auth work
const _SUSPICIOUS_PATTERNS = [
  /\.\./,                         // path traversal
  /<script/i,                     // XSS attempt in URL
  /\x00/,                         // null byte injection
  /(%2e){2}/i,                    // URL-encoded dot-dot
  /(%00)/i,                       // URL-encoded null byte
  /union[\s+%20]+select/i,        // SQLi pattern
  /etc\/passwd/i,                 // LFI
  /\/wp-(?:admin|login|content)/i,// WordPress scanner
  /\/phpmy/i,                     // phpMyAdmin scanner
  /\.env(?:\.local)?$/i,          // .env file probe
  /\.git(?:\/|$)/,                // .git directory probe
  /\.(php|asp|aspx|jsp|cgi)$/i,  // Server-side script probes
  /\/shell(?:\/|$)/i,             // Shell probe
  /\/proc\/self/i,                // Linux proc probe
  /\/etc\/shadow/i,               // Shadow file probe
  /base64_decode/i,               // PHP webshell pattern
  /eval\s*\(/i,                   // eval injection
  /system\s*\(/i,                 // system() call injection
];

function isSuspiciousPath(pathname: string): boolean {
  return _SUSPICIOUS_PATTERNS.some((re) => re.test(pathname));
}

// Layer 2 — Check for suspiciously large or malformed query strings
function hasMaliciousQuery(search: string): boolean {
  if (search.length > 2000) return true; // Prevent oversized query strings
  if (/<script/i.test(search)) return true;
  if (/\x00/.test(search)) return true;
  return false;
}

/**
 * Paths where a middleware failure must NOT let the request through.
 * Everything else (the public marketing site) still fails open, so a brief
 * Supabase hiccup degrades the security layer instead of taking the site down.
 */
function isProtectedPath(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/developer") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/api/admin") ||
    pathname.startsWith("/api/developer")
  );
}

export async function middleware(request: NextRequest) {
  try {
    return await _middleware(request);
  } catch (err) {
    console.error("[middleware] unhandled error:", err);
    const { pathname } = request.nextUrl;
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());
    // Previously this returned NextResponse.next() unconditionally, so any
    // throw — a missing env var, a network blip in auth.getUser() — silently
    // disabled every gate below, including the /admin role check.
    if (isProtectedPath(pathname) || (pathname.startsWith("/api/") && isMutation)) {
      return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
    }
    return NextResponse.next();
  }
}

async function _middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Shared helper: only trusts the forwarded headers when a proxy we control
  // is known to rewrite them (TRUST_PROXY_HEADERS). Otherwise a client just
  // rotates the header and gets a fresh quota per request.
  const ip = clientIp(request);

  // Layer 31 — Reject suspicious paths and query strings immediately
  if (isSuspiciousPath(pathname) || hasMaliciousQuery(request.nextUrl.search)) {
    return new NextResponse(null, { status: 404 });
  }

  // Layer 2 — Rate-limit auth paths (10 req/min per IP per path) via Upstash.
  // The previous in-memory limiter and unused brute-force lockout machinery
  // were per-instance only and bypassed across Vercel cold-starts.
  const isAuthPath =
    pathname === "/auth/signin" ||
    pathname === "/auth/signup" ||
    pathname === "/auth/reset-password" ||
    pathname.startsWith("/api/auth");

  // Only actual attempts, never page views. Next prefetches the "Sign in" link
  // from every page, so limiting GETs meant ordinary browsing exhausted the
  // quota and returned 429s on unrelated pages.
  //
  // The path goes in the SCOPE and the client id stays the identifier, so the
  // limiter can still recognise an unidentifiable client — a compound
  // `${ip}:${pathname}` identifier hid that and put everyone in one bucket.
  const isAuthAttempt =
    isAuthPath && !["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase());

  if (isAuthAttempt) {
    const ok = await ratelimit(`auth:${pathname}`, ip, { limit: 10, windowSec: 60 });
    if (!ok) {
      return new NextResponse("Too many requests", {
        status: 429,
        headers: { "Retry-After": "60", "Content-Type": "text/plain" },
      });
    }
  }

  // Layer 33 — CSRF enforcement for /api/* mutations
  // Double-submit cookie: the client interceptor (lib/security/csrf-client.ts)
  // attaches x-csrf-token; verifyCsrfToken() compares it to the cookie set by
  // /api/csrf. Allowlist:
  //   - GET/HEAD/OPTIONS                  (read-only, no CSRF risk)
  //   - /api/csrf                         (issuance endpoint)
  //   - /api/auth/*                       (Supabase auth callbacks/proxies)
  //
  // Two former exemptions were removed because both were bypasses with no
  // consumer:
  //   - `pathname.includes("/webhook")` matched a substring anywhere in the
  //     path, and there is not a single webhook route in this app. Any route
  //     with a dynamic segment could be handed the literal value "webhook" to
  //     skip CSRF entirely.
  //   - `!!request.headers.get("x-internal-token")` tested only that the
  //     header was PRESENT — the value was never compared against anything.
  //     Sending `x-internal-token: x` disabled CSRF on every mutating route.
  //     Nothing inbound ever needed it; it was only ever sent outbound to the
  //     (now retired) FastAPI backend.
  if (pathname.startsWith("/api/")) {
    const method = request.method.toUpperCase();
    const isMutation = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
    const csrfExempt =
      pathname === "/api/csrf" ||
      pathname.startsWith("/api/auth/");
    if (isMutation && !csrfExempt) {
      const header = request.headers.get("x-csrf-token");
      const cookie = request.cookies.get("csrf_token")?.value;
      if (!header || !cookie) {
        return NextResponse.json({ error: "CSRF token missing" }, { status: 403 });
      }
      if (header.length !== cookie.length) {
        return NextResponse.json({ error: "CSRF token invalid" }, { status: 403 });
      }
      // Constant-time compare without depending on Node crypto in edge runtime
      let mismatch = 0;
      for (let i = 0; i < header.length; i++) {
        mismatch |= header.charCodeAt(i) ^ cookie.charCodeAt(i);
      }
      if (mismatch !== 0) {
        return NextResponse.json({ error: "CSRF token invalid" }, { status: 403 });
      }
    }
  }

  let supabaseResponse = NextResponse.next({ request });

  // Identify the caller. The fast path verifies the JWT locally (<1ms); the
  // gotrue round-trip (~100ms per request) is paid only when the token is
  // absent-but-cookied, invalid, or inside its final minute — i.e. exactly
  // when a session refresh (with its Set-Cookie write-back) might be needed.
  // Revocation trade-off documented in lib/auth/verify-session.ts.
  let user: { id: string } | null = null;
  const allCookies = request.cookies.getAll();
  const hasAuthCookie = allCookies.some((c) => /^sb-[^=]*-auth-token/.test(c.name));

  if (hasAuthCookie) {
    const verified = await verifySessionFromCookies(allCookies);
    if (verified && verified.exp - Date.now() / 1000 > 60) {
      user = { id: verified.userId };
    } else {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          cookies: {
            getAll() { return request.cookies.getAll(); },
            setAll(cookiesToSet) {
              cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
              supabaseResponse = NextResponse.next({ request });
              cookiesToSet.forEach(({ name, value, options }) =>
                supabaseResponse.cookies.set(name, value, options),
              );
            },
          },
        },
      );
      const { data } = await supabase.auth.getUser();
      user = data.user;
    }
  }

  // One lookup per request, reused by every gate below. It answers both "does
  // this account still exist" and "what may it do"; asking twice would double
  // the database round-trips on exactly the paths that gate the most.
  const lookup: RoleLookup = user ? await getUserRole(user.id) : { status: "error" };
  const role = roleOf(lookup);

  // A verified token whose account no longer exists: end the session before
  // any route gate gets to interpret a missing profile as a plain client.
  if (user && lookup.status === "missing") {
    return signOutResponse(request, "/auth/signin");
  }

  // ── Layer 2b: /dashboard — clients only ──────────────────────────────────
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/signin";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    if (role === "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      return NextResponse.redirect(url);
    }
    if (role === "developer") {
      const url = request.nextUrl.clone();
      url.pathname = "/developer";
      return NextResponse.redirect(url);
    }
  }

  // ── Layer 2c: Auth pages — redirect already-logged-in users ──────────────
  if ((pathname === "/auth/signin" || pathname === "/auth/signup") && user) {
    const url = request.nextUrl.clone();
    url.pathname = role === "admin" ? "/admin" : role === "developer" ? "/developer" : "/dashboard";
    return NextResponse.redirect(url);
  }

  // ── Layer 2c-2: /developer — developers only ─────────────────────────────
  if (pathname === "/developer" || pathname.startsWith("/developer/")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/signin";
      return NextResponse.redirect(url);
    }
    if (role === "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/admin";
      return NextResponse.redirect(url);
    }
    if (role !== "developer") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  // ── Layer 2d: /admin — admins only ───────────────────────────────────────
  // Redirect unauthenticated visitors to "/" with no ?next hint — hides
  // the existence of /admin from the public.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      url.search = "";
      return NextResponse.redirect(url);
    }
    if (role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  // Layer 1 — HSTS and mixed-content upgrade, decided per REQUEST rather than
  // per build. next.config.mjs cannot emit these: headers() is baked into
  // routes-manifest.json at build time, so one artifact would have to guess
  // whether it will be served over TLS, and a plain-http deployment that
  // guessed wrong breaks every navigation (upgrade-insecure-requests) and
  // poisons the browser's HSTS store for the host.
  //
  // Trusting x-forwarded-proto here is safe in the direction that matters: a
  // forged value only makes the forger's own browser enforce https, and per
  // RFC 6797 a browser MUST ignore HSTS that arrived over a non-secure
  // transport. Static assets skip middleware, but HSTS is host-scoped and
  // every document request passes through here, so the host still gets pinned.
  const isHttps =
    request.headers.get("x-forwarded-proto")?.split(",")[0].trim() === "https" ||
    request.nextUrl.protocol === "https:";
  if (isHttps) {
    supabaseResponse.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
    // A second CSP header is enforced independently of the first. This policy
    // names only upgrade-insecure-requests, so it adds the upgrade without
    // restricting any source list.
    supabaseResponse.headers.append("Content-Security-Policy", "upgrade-insecure-requests");
  }

  // Layer 7d — Security headers on all responses (belt-and-suspenders with next.config.mjs)
  supabaseResponse.headers.set("X-Content-Type-Options", "nosniff");
  supabaseResponse.headers.set("X-Frame-Options", "DENY");
  supabaseResponse.headers.set("X-XSS-Protection", "1; mode=block");
  supabaseResponse.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // `self`, not `*`: the voice demo needs camera/mic on our own origin, but
  // `*` also handed them to any cross-origin iframe.
  supabaseResponse.headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()");
  supabaseResponse.headers.set("Cross-Origin-Opener-Policy", "same-origin");

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Run middleware on everything except Next's own static output.
    //
    // The previous pattern also excluded `.*\.(svg|png|...|css|js)$`, and that
    // alternative was NOT scoped under _next/ — so ANY path ending in one of
    // those extensions skipped the whole middleware: no suspicious-path check,
    // no rate limit, no CSRF, no session refresh, no role gate. App Router
    // dynamic segments made it reachable on real endpoints, because
    // /api/admin/solutions/<uuid>.js matches [id]/route.ts with the suffix
    // swallowed into the id.
    //
    // Letting middleware run over /public assets costs a few milliseconds per
    // asset and closes the bypass completely.
    "/((?!_next/static|_next/image|favicon\\.ico).*)",
  ],
};
