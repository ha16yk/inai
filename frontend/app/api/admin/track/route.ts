/**
 * GET /api/admin/track
 *
 * Aggregated analytics for the admin track page.
 * Admin-only — requires authenticated session with role=admin.
 *
 * Returns:
 *   - overview: pageviews & sessions for last 30 days (daily)
 *   - top_pages: top 10 pages by views last 7 days
 *   - top_events: event counts last 7 days
 *   - device_split: mobile/tablet/desktop distribution last 30 days
 *   - traffic_sources: utm_source counts last 30 days
 *   - recent_sessions: last 20 sessions with their event journeys
 *   - live_now: events in the last 5 minutes (unique session_ids)
 *   - funnel: counts for pageview → form_start → form_submit → sign_up
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svcClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const svc = svcClient();
  const { searchParams } = new URL(req.url);
  const days = Math.min(parseInt(searchParams.get("days") ?? "30", 10), 90);
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const since7d = new Date(Date.now() - 7 * 86400_000).toISOString();
  const since5m = new Date(Date.now() - 5 * 60_000).toISOString();

  const [
    overviewRes,
    topPagesRes,
    topEventsRes,
    deviceRes,
    sourcesRes,
    recentSessionsRes,
    liveRes,
    funnelRes,
    countryRes,
    browserRes,
  ] = await Promise.all([
    // Daily pageviews + unique sessions
    svc.rpc("analytics_daily_overview", { since_ts: since, days_back: days }),
    // Top pages by views
    svc
      .from("analytics_events")
      .select("page")
      .eq("event", "pageview")
      .gte("created_at", since7d)
      .limit(2000),
    // Event type counts
    svc
      .from("analytics_events")
      .select("event")
      .gte("created_at", since7d)
      .limit(5000),
    // Device split
    svc
      .from("analytics_events")
      .select("device")
      .gte("created_at", since)
      .not("device", "is", null)
      .limit(10000),
    // Traffic sources
    svc
      .from("analytics_events")
      .select("utm_source")
      .gte("created_at", since)
      .not("utm_source", "is", null)
      .limit(5000),
    // Recent sessions
    svc
      .from("analytics_events")
      .select("session_id, visitor_id, user_id, event, page, created_at, device, country, browser")
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(500),
    // Live now (last 5 min)
    svc
      .from("analytics_events")
      .select("session_id, page, event, created_at")
      .gte("created_at", since5m)
      .order("created_at", { ascending: false })
      .limit(200),
    // Funnel counts
    svc
      .from("analytics_events")
      .select("event")
      .in("event", ["pageview", "form_start", "form_submit", "sign_up"])
      .gte("created_at", since),
    // Country distribution
    svc
      .from("analytics_events")
      .select("country")
      .gte("created_at", since)
      .not("country", "is", null)
      .limit(10000),
    // Browser distribution
    svc
      .from("analytics_events")
      .select("browser")
      .gte("created_at", since)
      .not("browser", "is", null)
      .limit(10000),
  ]);

  // ── Aggregate top pages ──────────────────────────────────────────────────────
  const pageCount: Record<string, number> = {};
  for (const row of (topPagesRes.data ?? [])) {
    pageCount[row.page] = (pageCount[row.page] ?? 0) + 1;
  }
  const top_pages = Object.entries(pageCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([page, views]) => ({ page, views }));

  // ── Aggregate events ─────────────────────────────────────────────────────────
  const eventCount: Record<string, number> = {};
  for (const row of (topEventsRes.data ?? [])) {
    eventCount[row.event] = (eventCount[row.event] ?? 0) + 1;
  }
  const top_events = Object.entries(eventCount)
    .sort((a, b) => b[1] - a[1])
    .map(([event, count]) => ({ event, count }));

  // ── Device split ─────────────────────────────────────────────────────────────
  const deviceCount: Record<string, number> = {};
  for (const row of (deviceRes.data ?? [])) {
    if (row.device) deviceCount[row.device] = (deviceCount[row.device] ?? 0) + 1;
  }
  const total_device = Object.values(deviceCount).reduce((s, n) => s + n, 0);
  const device_split = Object.entries(deviceCount).map(([device, count]) => ({
    device,
    count,
    pct: total_device > 0 ? Math.round((count / total_device) * 100) : 0,
  }));

  // ── Traffic sources ──────────────────────────────────────────────────────────
  const srcCount: Record<string, number> = {};
  for (const row of (sourcesRes.data ?? [])) {
    if (row.utm_source) srcCount[row.utm_source] = (srcCount[row.utm_source] ?? 0) + 1;
  }
  const traffic_sources = Object.entries(srcCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([source, count]) => ({ source, count }));

  // ── Recent sessions (group events by session) ────────────────────────────────
  const sessionMap = new Map<string, {
    session_id: string; visitor_id: string; user_id: string | null;
    device: string | null; country: string | null; browser: string | null;
    started_at: string; events: { event: string; page: string; at: string }[];
  }>();
  for (const row of (recentSessionsRes.data ?? []).reverse()) {
    if (!sessionMap.has(row.session_id)) {
      sessionMap.set(row.session_id, {
        session_id: row.session_id,
        visitor_id: row.visitor_id,
        user_id: row.user_id,
        device: row.device,
        country: row.country,
        browser: row.browser,
        started_at: row.created_at,
        events: [],
      });
    }
    sessionMap.get(row.session_id)!.events.push({
      event: row.event,
      page: row.page,
      at: row.created_at,
    });
  }
  const recent_sessions = Array.from(sessionMap.values())
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
    .slice(0, 20)
    .map(s => ({ ...s, events: s.events.slice(-10) })); // last 10 events per session

  // ── Live now ─────────────────────────────────────────────────────────────────
  const liveSessionIds = new Set<string>();
  const live_pages: Record<string, string> = {};
  for (const row of (liveRes.data ?? [])) {
    if (!liveSessionIds.has(row.session_id)) {
      liveSessionIds.add(row.session_id);
      live_pages[row.session_id] = row.page;
    }
  }
  const live_now = {
    count: liveSessionIds.size,
    sessions: Array.from(liveSessionIds).map(sid => ({ session_id: sid, page: live_pages[sid] })).slice(0, 10),
  };

  // ── Funnel ───────────────────────────────────────────────────────────────────
  const funnelCount: Record<string, number> = { pageview: 0, form_start: 0, form_submit: 0, sign_up: 0 };
  for (const row of (funnelRes.data ?? [])) {
    funnelCount[row.event] = (funnelCount[row.event] ?? 0) + 1;
  }
  const funnel = [
    { step: "Visited", count: funnelCount.pageview },
    { step: "Started Form", count: funnelCount.form_start },
    { step: "Submitted Form", count: funnelCount.form_submit },
    { step: "Signed Up", count: funnelCount.sign_up },
  ];

  // ── Countries ────────────────────────────────────────────────────────────────
  const cntCount: Record<string, number> = {};
  for (const row of (countryRes.data ?? [])) {
    if (row.country) cntCount[row.country] = (cntCount[row.country] ?? 0) + 1;
  }
  const countries = Object.entries(cntCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([country, count]) => ({ country, count }));

  // ── Browsers ─────────────────────────────────────────────────────────────────
  const brCount: Record<string, number> = {};
  for (const row of (browserRes.data ?? [])) {
    if (row.browser) brCount[row.browser] = (brCount[row.browser] ?? 0) + 1;
  }
  const browsers = Object.entries(brCount)
    .sort((a, b) => b[1] - a[1])
    .map(([browser, count]) => ({ browser, count }));

  // ── Daily overview (if RPC not available, fall back to raw query) ─────────────
  let daily_overview = overviewRes.data ?? [];
  if (!daily_overview.length) {
    // Fallback: compute from raw events
    const rawRes = await svc
      .from("analytics_events")
      .select("event, session_id, created_at")
      .gte("created_at", since)
      .order("created_at")
      .limit(50000);
    const dayMap: Record<string, { date: string; pageviews: number; sessions: Set<string> }> = {};
    for (const row of (rawRes.data ?? [])) {
      const date = row.created_at.slice(0, 10);
      if (!dayMap[date]) dayMap[date] = { date, pageviews: 0, sessions: new Set() };
      if (row.event === "pageview") dayMap[date].pageviews++;
      dayMap[date].sessions.add(row.session_id);
    }
    daily_overview = Object.values(dayMap)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(d => ({ date: d.date, pageviews: d.pageviews, sessions: d.sessions.size }));
  }

  return NextResponse.json({
    daily_overview,
    top_pages,
    top_events,
    device_split,
    traffic_sources,
    recent_sessions,
    live_now,
    funnel,
    countries,
    browsers,
    period_days: days,
  });
}
