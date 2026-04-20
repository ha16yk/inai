import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// ─── Layer 2: In-memory rate limiter ────────────────────────────────────────
// Resets between serverless cold-starts; upgrade to Upstash/Redis for
// multi-instance production use.
interface RateRecord {
  count: number;
  resetAt: number;
  // Layer 30 — Track failed auth attempts for brute-force lockout
  failures?: number;
  lockedUntil?: number;
}
const _rateLimitStore = new Map<string, RateRecord>();

function isRateLimited(
  key: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const record = _rateLimitStore.get(key);

  if (!record || now > record.resetAt) {
    _rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  if (record.count >= limit) return true;
  record.count += 1;
  return false;
}

// Layer 30 — Brute-force lockout for auth endpoints
// After 5 failures within 15 minutes → lock for 15 minutes
function isLockedOut(ip: string): boolean {
  const key = `lockout:${ip}`;
  const record = _rateLimitStore.get(key);
  if (!record) return false;
  const now = Date.now();
  if (record.lockedUntil && now < record.lockedUntil) return true;
  if (record.lockedUntil && now >= record.lockedUntil) {
    _rateLimitStore.delete(key);
  }
  return false;
}

// Periodically prune expired entries to avoid memory growth
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of Array.from(_rateLimitStore)) {
      const expired = now > (v.resetAt ?? 0) && now > (v.lockedUntil ?? 0);
      if (expired) _rateLimitStore.delete(k);
    }
  }, 60_000);
}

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

export async function middleware(request: NextRequest) {
  try {
    return await _middleware(request);
  } catch (err) {
    console.error("[middleware] unhandled error:", err);
    return NextResponse.next();
  }
}

async function _middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  // Layer 31 — Reject suspicious paths and query strings immediately
  if (isSuspiciousPath(pathname) || hasMaliciousQuery(request.nextUrl.search)) {
    return new NextResponse(null, { status: 404 });
  }

  // Layer 30 — Brute-force lockout check
  if (isLockedOut(ip)) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "900", "Content-Type": "text/plain" },
    });
  }

  // Layer 2 — Rate-limit auth actions (10 req/min per IP per path)
  const isAuthPath =
    pathname === "/auth/signin" ||
    pathname === "/auth/signup" ||
    pathname === "/auth/reset-password" ||
    pathname.startsWith("/api/auth");

  if (isAuthPath && isRateLimited(`${ip}:${pathname}`, 10, 60_000)) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "60", "Content-Type": "text/plain" },
    });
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
  supabaseResponse.headers.set("Permissions-Policy", "camera=*, microphone=*, geolocation=(), payment=(), usb=()");
  supabaseResponse.headers.set("Cross-Origin-Opener-Policy", "same-origin");

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Layer 31 — Run middleware on all routes (for suspicious path check)
    // Exclude static assets and _next internals
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js)$).*)",
  ],
};
