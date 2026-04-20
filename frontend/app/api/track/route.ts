/**
 * POST /api/track
 *
 * Public endpoint — collects behavioural events from the browser.
 * Rate-limited to 120 events/min per IP to prevent abuse.
 * Server-side enrichment: user identity from session cookie, country from CDN headers.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// ── In-process rate limiter (same pattern as middleware) ──────────────────────
const _store = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = _store.get(ip);
  if (!rec || now > rec.resetAt) {
    _store.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  if (rec.count >= 120) return true;
  rec.count++;
  return false;
}

// ── Browser UA → simple device/browser labels ──────────────────────────────────
function parseUA(ua: string): { device: "mobile" | "tablet" | "desktop"; browser: string } {
  const mobile = /iPhone|Android.*Mobile|IEMobile|Opera Mini/i.test(ua);
  const tablet = /iPad|Android(?!.*Mobile)/i.test(ua);
  const device = mobile ? "mobile" : tablet ? "tablet" : "desktop";

  let browser = "Other";
  if (/Edg\//i.test(ua))        browser = "Edge";
  else if (/OPR\//i.test(ua))   browser = "Opera";
  else if (/Chrome\//i.test(ua))browser = "Chrome";
  else if (/Safari\//i.test(ua))browser = "Safari";
  else if (/Firefox\//i.test(ua))browser = "Firefox";

  return { device, browser };
}

export async function POST(req: NextRequest) {
  // Body size limit (4 KB is plenty for an analytics event)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ ok: false }, { status: 413 });
  }

  const ip =
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";

  if (isRateLimited(ip)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Validate required fields
  const session_id  = typeof body.session_id === "string" ? body.session_id.slice(0, 64)  : null;
  const visitor_id  = typeof body.visitor_id === "string" ? body.visitor_id.slice(0, 64)  : null;
  const event       = typeof body.event      === "string" ? body.event.slice(0, 80)        : null;
  const page        = typeof body.page       === "string" ? body.page.slice(0, 500)        : null;

  if (!session_id || !visitor_id || !event || !page) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Server-side enrichment
  const ua      = req.headers.get("user-agent") ?? "";
  const { device, browser } = parseUA(ua);
  const country = (
    req.headers.get("cf-ipcountry") ??
    req.headers.get("x-vercel-ip-country") ??
    null
  )?.slice(0, 2) ?? null;

  // Resolve logged-in user from session cookie (best-effort, no error on failure)
  let user_id: string | null = null;
  try {
    const cookieStore = await cookies();
    const anonClient  = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await anonClient.auth.getUser();
    user_id = user?.id ?? null;
  } catch { /* anonymous visitor */ }

  // Extract UTM params
  const utm_source   = typeof body.utm_source   === "string" ? body.utm_source.slice(0, 100)   : null;
  const utm_medium   = typeof body.utm_medium   === "string" ? body.utm_medium.slice(0, 100)   : null;
  const utm_campaign = typeof body.utm_campaign === "string" ? body.utm_campaign.slice(0, 100) : null;
  const referrer     = typeof body.referrer     === "string" ? body.referrer.slice(0, 500)     : null;
  const screen_w     = typeof body.screen_w     === "number" ? Math.floor(body.screen_w)       : null;
  // Bound properties to prevent oversized arbitrary JSON storage
  const rawProps = body.properties && typeof body.properties === "object" ? body.properties : {};
  const properties = JSON.stringify(rawProps).length <= 2048
    ? rawProps
    : {};

  // Insert using service role (bypasses RLS)
  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  await svc.from("analytics_events").insert({
    session_id,
    visitor_id,
    user_id,
    event,
    page,
    referrer,
    properties,
    device,
    screen_w,
    browser,
    country,
    utm_source,
    utm_medium,
    utm_campaign,
  });

  return NextResponse.json({ ok: true });
}
