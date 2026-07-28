/**
 * GET /api/admin/analytics
 * Returns real platform analytics from the database.
 */

import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

function monthLabel(offset: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - offset);
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function startOfMonth(offset: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - offset, 1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function endOfMonth(offset: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - offset + 1, 0);
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const db = svc();

  // Last 6 months of revenue (paid invoices) + new leads + conversion
  // Run ALL month queries in parallel instead of sequentially
  const MONTHS = 6;
  const labels: string[] = [];
  const monthRanges: Array<{ start: string; end: string }> = [];
  for (let i = MONTHS - 1; i >= 0; i--) {
    labels.push(monthLabel(i));
    monthRanges.push({ start: startOfMonth(i), end: endOfMonth(i) });
  }

  const monthResults = await Promise.all(
    monthRanges.map(({ start, end }) =>
      Promise.all([
        db.from("invoices")
          .select("total_amd")
          .eq("status", "paid")
          .gte("created_at", start)
          .lte("created_at", end),
        db.from("leads")
          .select("id", { count: "exact", head: true })
          .gte("created_at", start)
          .lte("created_at", end),
      ])
    )
  );

  const revenueByMonth = monthResults.map(([revRes]) =>
    (revRes.data ?? []).reduce((sum, inv) => sum + (inv.total_amd ?? 0), 0)
  );
  const leadsByMonth = monthResults.map(([, leadsRes]) => leadsRes.count ?? 0);

  // Current stats
  const [
    activeClientRowsRes,
    totalLeadsRes,
    convertedLeadsRes,
    solutionsRes,
    topPagesRes,
    tokenCostRes,
  ] = await Promise.all([
    db.from("solution_assignments").select("client_id").eq("status", "active"),
    db.from("leads").select("id", { count: "exact", head: true }),
    db.from("leads").select("id", { count: "exact", head: true }).eq("status", "converted"),
    db.from("solutions")
      .select("id, title_en, slug")
      .eq("is_published", true)
      .limit(5),
    // Solution page views come from analytics_events, which /api/track
    // actually writes. This used to query a `page_events` table that no
    // migration ever created and nothing ever populated, so "top solutions"
    // was permanently all-zeros.
    db.from("analytics_events")
      .select("page")
      .eq("event", "pageview")
      .like("page", "/solutions/%")
      .gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString())
      .limit(1000),
    db.from("token_logs")
      .select("cost_estimate_usd")
      .gte("created_at", startOfMonth(0)),
  ]);

  const totalLeads    = totalLeadsRes.count ?? 0;
  const converted     = convertedLeadsRes.count ?? 0;
  const conversionPct = totalLeads > 0 ? Math.round((converted / totalLeads) * 100) : 0;
  const activeClients = new Set((activeClientRowsRes.data ?? []).map(r => r.client_id)).size;
  const currentMRR    = revenueByMonth[revenueByMonth.length - 1] ?? 0;
  const prevMRR       = revenueByMonth[revenueByMonth.length - 2] ?? 0;
  const mrrDelta      = prevMRR > 0 ? (((currentMRR - prevMRR) / prevMRR) * 100).toFixed(1) : null;
  const apiCostUSD    = (tokenCostRes.data ?? []).reduce((s, r) => s + (r.cost_estimate_usd ?? 0), 0);
  const apiCostAMD    = Math.round(apiCostUSD * 390);

  // Top solutions by page views, counted by slug from the /solutions/<slug>
  // path rather than by a solution_id column nothing ever wrote.
  const viewCounts: Record<string, number> = {};
  for (const ev of topPagesRes.data ?? []) {
    const slug = (ev.page ?? "").split("/solutions/")[1]?.split(/[/?#]/)[0];
    if (slug) viewCounts[slug] = (viewCounts[slug] ?? 0) + 1;
  }
  const topSolutions = (solutionsRes.data ?? [])
    .map(s => ({ name: s.title_en, views: viewCounts[s.slug] ?? 0 }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  const res = NextResponse.json({
    labels,
    revenue:        revenueByMonth,
    leads:          leadsByMonth,
    activeClients,
    currentMRR,
    mrrDelta,
    conversionPct,
    apiCostAMD,
    topSolutions,
  });
  res.headers.set("Cache-Control", "private, max-age=60, stale-while-revalidate=120");
  return res;
}
