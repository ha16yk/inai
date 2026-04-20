import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Layer 5 — Input validation helpers
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  return value.trim().slice(0, maxLen) || null;
}

// Layer 2 — Per-IP rate limiter: max 10 submissions per hour
// Same trade-off as middleware: resets on cold start; upgrade to Redis for production multi-instance.
interface RateRecord { count: number; resetAt: number }
const _leadRateStore = new Map<string, RateRecord>();

function isLeadRateLimited(ip: string): boolean {
  const now = Date.now();
  const record = _leadRateStore.get(ip);
  if (!record || now > record.resetAt) {
    _leadRateStore.set(ip, { count: 1, resetAt: now + 3_600_000 });
    return false;
  }
  if (record.count >= 10) return true;
  record.count += 1;
  return false;
}

// Public endpoint — allows unauthenticated lead submissions (book-a-demo form)
export async function POST(req: NextRequest) {
  // Layer 18 — Body size limit (max 16 KB for a lead form submission)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 16_384) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Layer 2 — Rate limit by IP before doing any work
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (isLeadRateLimited(ip)) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "3600", "Content-Type": "text/plain" },
    });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Layer 5 — Validate and sanitize all inputs
  const name = sanitizeString(body.name, 120);
  const email = sanitizeString(body.email, 254);
  const company = sanitizeString(body.company, 120);
  const phone = sanitizeString(body.phone, 30);
  const message = sanitizeString(body.message, 2000);

  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
  }

  // Layer 5 — Honeypot field: bots fill this, humans don't
  if (body.website !== undefined && body.website !== "") {
    // Silently return success to not alert bots
    return NextResponse.json({ ok: true });
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  // Layer 33 — Duplicate email guard: silently succeed to avoid email enumeration
  const { data: existing } = await supabase
    .from("leads")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ ok: true });
  }

  const { data: inserted, error } = await supabase.from("leads").insert({
    full_name: name,
    name,
    email,
    company,
    phone,
    message,
    source: "website",
    status: "new",
    qualification_score: null,
    follow_up_count: 0,
  }).select("id").single();

  if (error || !inserted) {
    return NextResponse.json({ error: "Submission failed" }, { status: 500 });
  }

  // Fire qualification agent in the background (non-blocking)
  const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8000";
  const internalToken = process.env.INTERNAL_TOKEN ?? "";
  fetch(`${backendUrl}/api/leads/qualify/${inserted.id}`, {
    method: "POST",
    headers: { "X-Internal-Token": internalToken },
  }).catch(() => {
    // Best-effort — qualification failure never blocks the lead form
  });

  return NextResponse.json({ ok: true });
}
