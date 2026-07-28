/**
 * GET  /api/admin/solution-assignments/[id]/invoice  — list invoices for this assignment
 * POST /api/admin/solution-assignments/[id]/invoice  — manually generate an invoice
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

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  const db = svc();

  const { data, error } = await db
    .from("invoices")
    .select("id, client_id, assignment_id, solution_name, amount, total, total_amd, currency, status, due_date, created_at")
    .eq("assignment_id", id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  const db = svc();

  // Fetch assignment + solution name
  const { data: assignment, error: assErr } = await db
    .from("solution_assignments")
    .select("*, solution:solutions(title_en)")
    .eq("id", id)
    .single();

  if (assErr || !assignment) {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }

  if (assignment.status === "cancelled") {
    return NextResponse.json({ error: "Cannot invoice a cancelled assignment" }, { status: 400 });
  }

  const body = await req.json() as Record<string, unknown>;

  // period_start defaults to today, period_end to end of billing cycle
  const now = new Date();
  const period_start = typeof body.period_start === "string"
    ? body.period_start
    : now.toISOString().slice(0, 10);

  const periodEnd = new Date(period_start);
  if (assignment.billing_cycle === "annual") {
    periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    periodEnd.setDate(periodEnd.getDate() - 1);
  } else if (assignment.billing_cycle === "monthly") {
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    periodEnd.setDate(periodEnd.getDate() - 1);
  } else {
    // one_time: use same day
    periodEnd.setDate(periodEnd.getDate() + 0);
  }

  const period_end = typeof body.period_end === "string"
    ? body.period_end
    : periodEnd.toISOString().slice(0, 10);

  // due_date defaults to 14 days after period_start
  const dueDate = new Date(period_start);
  dueDate.setDate(dueDate.getDate() + 14);
  const due_date = typeof body.due_date === "string"
    ? body.due_date
    : dueDate.toISOString().slice(0, 10);

  const amount = typeof body.total_amd === "number" && body.total_amd > 0
    ? body.total_amd
    : assignment.price_amd;

  const solutionTitle = Array.isArray(assignment.solution)
    ? (assignment.solution[0]?.title_en ?? "Solution")
    : ((assignment.solution as { title_en?: string } | null)?.title_en ?? "Solution");

  const { data: invoice, error: invErr } = await db
    .from("invoices")
    .insert({
      client_id: assignment.client_id,
      assignment_id: id,
      solution_name: solutionTitle,
      period_start,
      period_end,
      billing_period_start: period_start,
      billing_period_end: period_end,
      due_date,
      total_amd: amount,
      total: amount, // legacy NOT NULL column from 005_billing.sql
      status: "sent",
    })
    .select()
    .single();

  if (invErr) return NextResponse.json({ error: invErr.message }, { status: 500 });

  // Notify client about the new invoice
  if (invoice && assignment.client_id) {
    await db.from("notifications").insert({
      client_id: assignment.client_id,
      type: "new_invoice",
      title: "New invoice available",
      body: `An invoice for ${Number(amount ?? 0).toLocaleString()} AMD (${solutionTitle}) is ready for payment.`,
      action_url: "/dashboard/billing",
      is_read: false,
    });
  }

  // Advance next_billing_date on the assignment
  const nextBilling = new Date(period_end);
  nextBilling.setDate(nextBilling.getDate() + 1);
  await db
    .from("solution_assignments")
    .update({ next_billing_date: nextBilling.toISOString().slice(0, 10) })
    .eq("id", id);

  return NextResponse.json(invoice, { status: 201 });
}
