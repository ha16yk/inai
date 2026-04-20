/**
 * GET /api/admin/discover-sessions
 * Returns all discover sessions with client profile info for the Insights page.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 200);

  const db = svc();

  const { data: sessions, error } = await db
    .from("discover_sessions")
    .select("id, client_id, quiz_answers, ai_recommendations, session_summary, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const clientIds = [...new Set((sessions ?? []).map(s => s.client_id).filter(Boolean))];
  const { data: profiles } = clientIds.length > 0
    ? await db.from("profiles").select("id, full_name, company_name").in("id", clientIds)
    : { data: [] };

  const profileMap = Object.fromEntries((profiles ?? []).map(p => [p.id, p]));

  const result = (sessions ?? []).map(s => ({
    ...s,
    client: s.client_id ? (profileMap[s.client_id] ?? null) : null,
  }));

  return NextResponse.json(result);
}
