import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ratelimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/security/client-ip";

// Layer 2 — Distributed rate limiting via Upstash Redis (sliding window).
// Falls back to per-instance memory if UPSTASH_REDIS_REST_URL is unset
// (local dev). See lib/rate-limit.ts.

// ── Role lookup (service role bypasses RLS) ──────────────────────────────────
// In-memory cache: avoids DB query on every middleware invocation.
// TTL 60s — role changes take effect within a minute.
const _roleCache = new Map<string, { role: string | null; expiresAt: number }>();

async function getUserRole(userId: string): Promise<string | null> {
  const cached = _roleCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) return cached.role;

  try {
    const serviceClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => [], setAll: () => {} } },
    );
    const { data } = await serviceClient
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();
    const role = data?.role ?? null;
    _roleCache.set(userId, { role, expiresAt: Date.now() + 60_000 });
    return role;
  } catch {
    return null;
  }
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

  const { data: { user } } = await supabase.auth.getUser();

  // ── Layer 2b: /dashboard — clients only ──────────────────────────────────
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/auth/signin";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    const role = await getUserRole(user.id);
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
    const role = await getUserRole(user.id);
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
    const role = await getUserRole(user.id);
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
    const role = await getUserRole(user.id);
    if (role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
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
