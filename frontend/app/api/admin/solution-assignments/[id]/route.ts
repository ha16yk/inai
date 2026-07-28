/**
 * PATCH /api/admin/solution-assignments/[id]  — update status, billing, or notes
 * DELETE /api/admin/solution-assignments/[id] — cancel assignment
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isUuid, badRequest } from "@/lib/security/validate";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  const body = await req.json() as Record<string, unknown>;

  const patch: Record<string, unknown> = {};

  if (typeof body.status === "string" && ["active", "paused", "cancelled"].includes(body.status)) {
    patch.status = body.status;
  }
  if (typeof body.billing_cycle === "string" && ["monthly", "annual", "one_time"].includes(body.billing_cycle)) {
    patch.billing_cycle = body.billing_cycle;
  }
  if (typeof body.price_amd === "number" && body.price_amd >= 0) {
    patch.price_amd = Math.round(body.price_amd);
  }
  if (typeof body.next_billing_date === "string") {
    patch.next_billing_date = body.next_billing_date;
  }
  if (typeof body.notes === "string") {
    patch.notes = body.notes.trim() || null;
  }
  if (typeof body.project_id === "string" || body.project_id === null) {
    patch.project_id = body.project_id;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const db = svc();
  const { data, error } = await db
    .from("solution_assignments")
    .update(patch)
    .eq("id", id)
    .select(`
      *,
      solution:solutions(id, title_en, slug, category),
      client:profiles!client_id(id, full_name, company_name),
      project:projects!solution_assignments_project_id_fkey(id, solution_name, stage, deadline, developer_id, developer:profiles!developer_id(id, full_name))
    `)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  return NextResponse.json(data);
}
