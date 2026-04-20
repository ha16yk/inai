import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function serviceClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

// Layer 4 — Admin authentication required
export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  try {
    const cookieStore = await cookies();
    const supabase = serviceClient(cookieStore);

    const [leadsRes, activeAssignRes, newLeadsRes, convertedRes, recentLeadsRes, solutionsRes, clientIdsRes] = await Promise.all([
      supabase.from("leads").select("id", { count: "exact", head: true }),
      supabase.from("solution_assignments").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new"),
      supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "converted"),
      supabase.from("leads")
        .select("id, name, email, company, status, qualification_score, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
      supabase.from("solutions").select("id", { count: "exact", head: true }),
      supabase.from("solution_assignments").select("client_id").eq("status", "active"),
    ]);

    const distinctClients = new Set((clientIdsRes.data ?? []).map(r => r.client_id)).size;

    const res = NextResponse.json({
      total_leads:     leadsRes.count      ?? 0,
      total_projects:  activeAssignRes.count ?? 0,
      new_leads:       newLeadsRes.count   ?? 0,
      converted_leads: convertedRes.count  ?? 0,
      total_solutions: solutionsRes.count  ?? 0,
      total_clients:   distinctClients,
      recent_leads:    recentLeadsRes.data ?? [],
    });
    res.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=60");
    return res;
  } catch {
    // Do not leak error details to the client
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
