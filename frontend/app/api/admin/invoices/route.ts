/**
 * GET  /api/admin/invoices  — list all invoices with client info
 * POST /api/admin/invoices  — manually create an invoice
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
  const clientId = searchParams.get("client_id");
  const status = searchParams.get("status");

  const db = svc();
  let query = db
    .from("invoices")
    .select(`
      *,
      client:profiles!client_id(id, full_name, company_name)
    `)
    .order("created_at", { ascending: false })
    .limit(200);

  if (clientId) query = query.eq("client_id", clientId);
  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  const client_id = typeof body.client_id === "string" ? body.client_id : "";
  if (!client_id) return NextResponse.json({ error: "client_id is required" }, { status: 400 });

  const now = new Date();
  // Treat empty strings as missing — PostgreSQL rejects "" for DATE columns
  const rawStart = typeof body.period_start === "string" && body.period_start ? body.period_start : null;
  const period_start = rawStart ?? now.toISOString().slice(0, 10);

  const periodEnd = new Date(period_start);
  periodEnd.setMonth(periodEnd.getMonth() + 1);
  periodEnd.setDate(periodEnd.getDate() - 1);
  const rawEnd = typeof body.period_end === "string" && body.period_end ? body.period_end : null;
  const period_end = rawEnd ?? periodEnd.toISOString().slice(0, 10);

  const dueDate = new Date(period_start);
  dueDate.setDate(dueDate.getDate() + 14);
  const rawDue = typeof body.due_date === "string" && body.due_date ? body.due_date : null;
  const due_date = rawDue ?? dueDate.toISOString().slice(0, 10);

  const total_amd = typeof body.total_amd === "number" && body.total_amd > 0
    ? Math.round(body.total_amd)
    : 0;

  const solution_name = typeof body.solution_name === "string"
    ? body.solution_name.trim() || null
    : null;

  const assignment_id = typeof body.assignment_id === "string"
    ? body.assignment_id || null
    : null;

  const status_val = typeof body.status === "string" &&
    ["draft", "sent"].includes(body.status)
    ? body.status
    : "sent";

  const line_items = Array.isArray(body.line_items) ? body.line_items : [];

  const db = svc();
  const { data, error } = await db
    .from("invoices")
    .insert({
      client_id,
      assignment_id,
      solution_name,
      period_start,
      period_end,
      due_date,
      total_amd,
      total: total_amd, // keep legacy column in sync
      billing_period_start: period_start,
      billing_period_end: period_end,
      status: status_val,
      line_items,
    })
    .select(`
      *,
      client:profiles!client_id(id, full_name, company_name)
    `)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
