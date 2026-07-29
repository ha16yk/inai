/**
 * GET /api/client/overview
 * Returns all projects + assignments + invoices for the authenticated client.
 * Uses service-role to avoid Supabase browser schema-cache issues with new columns.
 */

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue for an expired-but-refreshable session.
  let clientId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!clientId) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    clientId = user.id;
  }

  const db = svc();

  const [projectsRes, assignmentsRes, invoicesRes] = await Promise.all([
    // All projects for this client, with solution name from solutions table if linked
    db.from("projects")
      .select("id, solution_name, stage, stage_description, estimated_completion, deadline, assignment_id, solution_id, created_at, developer_id, developer:profiles!developer_id(id, full_name)")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(100),

    // Active assignments with solution info
    db.from("solution_assignments")
      .select("id, project_id, billing_cycle, price_amd, status, start_date, next_billing_date, solution:solutions(id, title_en, slug, category)")
      .eq("client_id", clientId)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(100),

    // Non-draft invoices
    db.from("invoices")
      .select("id, solution_name, period_start, period_end, due_date, total_amd, status, pdf_url, payment_proof_url, assignment_id, created_at")
      .eq("client_id", clientId)
      .neq("status", "draft")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return NextResponse.json({
    projects:    projectsRes.data    ?? [],
    assignments: assignmentsRes.data ?? [],
    invoices:    invoicesRes.data    ?? [],
    errors: [
      projectsRes.error?.message,
      assignmentsRes.error?.message,
      invoicesRes.error?.message,
    ].filter(Boolean),
  });
}
