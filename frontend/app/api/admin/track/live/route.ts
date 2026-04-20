/**
 * GET /api/admin/track/live
 *
 * Lightweight endpoint for real-time visitor data — meant to be polled every 5 s.
 * Returns:
 *   - sessions: active visitors in the last 2 minutes
 *   - feed:     recent events in the last 15 minutes
 *   - count:    number of live sessions
 */

import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svcClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const svc = svcClient();
  const since2m  = new Date(Date.now() -  2 * 60_000).toISOString();
  const since15m = new Date(Date.now() - 15 * 60_000).toISOString();

  const [liveRes, feedRes] = await Promise.all([
    svc
      .from("analytics_events")
      .select("session_id, visitor_id, user_id, page, event, device, country, browser, created_at")
      .gte("created_at", since2m)
      .order("created_at", { ascending: false })
      .limit(500),
    svc
      .from("analytics_events")
      .select("id, session_id, event, page, device, country, user_id, created_at")
      .gte("created_at", since15m)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const rows = liveRes.data ?? [];

  // Latest and oldest event per session
  const latestBySession: Record<string, (typeof rows)[0]> = {};
  const oldestBySession: Record<string, (typeof rows)[0]> = {};
  const eventCounts: Record<string, number> = {};
  const pagesPerSession: Record<string, string[]> = {};

  for (const row of rows) {
    if (!latestBySession[row.session_id]) latestBySession[row.session_id] = row;
    oldestBySession[row.session_id] = row;
    eventCounts[row.session_id] = (eventCounts[row.session_id] ?? 0) + 1;
    if (!pagesPerSession[row.session_id]) pagesPerSession[row.session_id] = [];
    if (!pagesPerSession[row.session_id].includes(row.page)) pagesPerSession[row.session_id].push(row.page);
  }

  const liveSessions = Object.entries(latestBySession).map(([sid, latest]) => ({
    session_id: sid,
    visitor_id: latest.visitor_id,
    user_id: latest.user_id as string | null,
    current_page: latest.page,
    device: latest.device as string | null,
    country: latest.country as string | null,
    browser: latest.browser as string | null,
    last_event: latest.event,
    last_seen: latest.created_at,
    first_seen: (oldestBySession[sid] ?? latest).created_at,
    event_count: eventCounts[sid] ?? 1,
    pages_visited: pagesPerSession[sid] ?? [],
    user: null as { email: string; full_name: string | null; role: string } | null,
  })).sort((a, b) => b.last_seen.localeCompare(a.last_seen));

  // Enrich with profile data for authenticated visitors
  const allUserIds = liveSessions.map(s => s.user_id).filter((id): id is string => id !== null);
  const userIds = allUserIds.filter((id, i) => allUserIds.indexOf(id) === i);
  if (userIds.length) {
    const [{ data: profiles }, { data: usersData }] = await Promise.all([
      svc.from("profiles").select("id, full_name, role").in("id", userIds),
      svc.auth.admin.listUsers({ perPage: 1000 }),
    ]);
    const emailMap: Record<string, string> = {};
    for (const u of usersData?.users ?? []) emailMap[u.id] = u.email ?? "";
    const map: Record<string, { email: string; full_name: string | null; role: string }> = {};
    for (const p of (profiles ?? [])) map[p.id] = { email: emailMap[p.id] ?? "", full_name: p.full_name, role: p.role };
    for (const s of liveSessions) if (s.user_id) s.user = map[s.user_id] ?? null;
  }

  return NextResponse.json({
    sessions: liveSessions,
    feed: feedRes.data ?? [],
    count: liveSessions.length,
  });
}
