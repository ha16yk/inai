import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

async function getSessionUserId(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    // Verify the JWT locally; only fall back to gotrue when that fails.
    const verified = await verifySessionFromCookies(cookieStore.getAll());
    if (verified) return verified.userId;

    const client = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await client.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

// Layer 9 — HTML-escape function to prevent XSS in email templates.
// Never interpolate user data into HTML without escaping first.
function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function serviceClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

// GET — admin only, returns recent errors
export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const supabase = serviceClient();
  const { data, error } = await supabase
    .from("app_errors")
    .select("id, type, message, stack, url, user_id, resolved, resolved_at, auto_resolved, resolved_reason, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

// Layer 14 — Rate limit error reports to prevent log flooding / DoS.
import { ratelimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/security/client-ip";

// POST — called by ErrorBoundary / frontend, no auth required
export async function POST(req: NextRequest) {
  // Layer 18 — Request body size limit (prevent oversized payloads)
  const contentLength = req.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > 20_000) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Layer 14 — Rate limit
  const ip = clientIp(req);
  if (!(await ratelimit("errors", ip, { limit: 20, windowSec: 60, failClosed: true }))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.slice(0, 2000) : "Unknown error";
  const stack   = typeof body.stack   === "string" ? body.stack.slice(0, 5000)   : null;
  const url     = typeof body.url     === "string" ? body.url.slice(0, 500)      : null;
  const type    = body.type === "backend" ? "backend" : "frontend";
  // Resolve user from session — never trust client-supplied user_id
  const userId  = await getSessionUserId();

  const supabase = serviceClient();
  const { data: inserted, error: dbErr } = await supabase
    .from("app_errors")
    .insert({ type, message, stack, url, user_id: userId })
    .select("id")
    .single();

  if (dbErr) {
    console.error("[errors] db insert failed:", dbErr.message);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  // Send email alert if ADMIN_EMAIL is configured
  const adminEmail = process.env.ADMIN_EMAIL;
  const resendKey  = process.env.RESEND_API_KEY;
  if (adminEmail && resendKey) {
    const subject = `[InAI Error] ${type === "backend" ? "Backend" : "Frontend"} error detected`;
    // Layer 9 — All user-controlled values are HTML-escaped before interpolation.
    const html = `
      <div style="font-family:monospace;background:#050508;color:#c8d4e0;padding:24px;max-width:600px">
        <div style="color:#ff4d4f;font-size:14px;font-weight:bold;margin-bottom:16px">
          &#x26A0; ${esc(type.toUpperCase())} ERROR — InAI Platform
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <tr><td style="color:#7a8a9a;padding:4px 0;width:80px">Message</td><td style="color:#e2e8f0">${esc(message)}</td></tr>
          ${url ? `<tr><td style="color:#7a8a9a;padding:4px 0">Page</td><td style="color:#00d4d0">${esc(url)}</td></tr>` : ""}
          ${userId ? `<tr><td style="color:#7a8a9a;padding:4px 0">User ID</td><td>${esc(userId)}</td></tr>` : ""}
          <tr><td style="color:#7a8a9a;padding:4px 0">Time</td><td>${esc(new Date().toISOString())}</td></tr>
        </table>
        ${stack ? `<pre style="margin-top:16px;background:#0f0f1a;padding:12px;font-size:11px;color:#7a8a9a;overflow:auto;white-space:pre-wrap;border:1px solid #1a1a2e">${esc(stack.slice(0, 1000))}</pre>` : ""}
        <div style="margin-top:20px">
          <a href="${esc(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000")}/admin/errors"
             style="background:#00d4d0;color:#050508;padding:8px 16px;font-weight:bold;text-decoration:none;font-size:11px">
            VIEW IN ADMIN &#x2192;
          </a>
        </div>
      </div>
    `;

    fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL ?? "InAi <hello@inai.am>",
        to: [adminEmail],
        subject,
        html,
      }),
    }).catch(() => {/* non-blocking */});
  }

  return NextResponse.json({ ok: true, id: (inserted as { id: string }).id });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// PATCH — mark error(s) resolved, optionally with a reason
export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  let body: { id?: unknown; ids?: unknown; reason?: unknown; auto?: unknown };
  try {
    body = (await req.json()) as { id?: unknown; ids?: unknown; reason?: unknown; auto?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Support bulk resolve via ids[]
  const ids: string[] = [];
  if (typeof body.id === "string" && UUID_RE.test(body.id)) ids.push(body.id);
  if (Array.isArray(body.ids)) {
    for (const v of body.ids) {
      if (typeof v === "string" && UUID_RE.test(v)) ids.push(v);
    }
  }
  if (ids.length === 0) {
    return NextResponse.json({ error: "Valid id or ids required" }, { status: 400 });
  }

  const reason     = typeof body.reason === "string" ? body.reason.slice(0, 1000) : null;
  const isAuto     = body.auto === true;
  const resolvedAt = new Date().toISOString();

  const supabase = serviceClient();
  await supabase
    .from("app_errors")
    .update({ resolved: true, resolved_at: resolvedAt, auto_resolved: isAuto, resolved_reason: reason })
    .in("id", ids);
  return NextResponse.json({ ok: true, count: ids.length });
}
