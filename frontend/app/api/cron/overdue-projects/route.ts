import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { buildEmailHtml, escapeHtml } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";

/**
 * Alert the admin about projects stuck in one stage for over 14 days.
 *
 * Ported from the retired FastAPI scheduler (backend/agents/project_manager.py
 * check_overdue_projects). That scheduler ran as an infinite asyncio loop
 * inside a serverless function, so it could never actually fire in production;
 * this runs from a real cron trigger instead (frontend/vercel.json).
 */

export const runtime = "nodejs";

const STALE_DAYS = 14;
const ACTIVE_STAGES_EXCLUDED = ["live", "maintenance"];

/** Constant-time compare so a wrong secret cannot be discovered byte by byte. */
function secretMatches(provided: string, expected: string): boolean {
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

export async function GET(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  // Fail closed: with no secret configured this endpoint stays shut rather
  // than becoming an unauthenticated trigger.
  if (!expected) {
    return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
  }
  const provided = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secretMatches(provided, expected)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const cutoff = new Date(Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const { data: projects, error } = await supabase
    .from("projects")
    .select("id, name, stage, stage_updated_at")
    .lt("stage_updated_at", cutoff)
    .not("stage", "in", `(${ACTIVE_STAGES_EXCLUDED.join(",")})`);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const stale = projects ?? [];
  if (stale.length === 0) {
    return NextResponse.json({ ok: true, overdue: 0 });
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  let emailed = false;
  if (adminEmail) {
    const rows = stale
      .map(
        (p) =>
          `<li><strong>${escapeHtml(p.name ?? "Untitled")}</strong> — stage ` +
          `<code>${escapeHtml(p.stage ?? "unknown")}</code> since ` +
          `${escapeHtml((p.stage_updated_at ?? "").slice(0, 10))}</li>`,
      )
      .join("");
    const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    emailed = await sendEmail({
      to:      adminEmail,
      subject: `${stale.length} project(s) stalled for over ${STALE_DAYS} days`,
      html:    buildEmailHtml({
        headline: "Projects need attention",
        body:     `These projects have not changed stage in over ${STALE_DAYS} days:<ul>${rows}</ul>`,
        ctaText:  "Open admin projects",
        ctaUrl:   `${base}/admin/projects`,
      }),
    });
  }

  return NextResponse.json({ ok: true, overdue: stale.length, emailed });
}
