/**
 * PATCH /api/admin/invoices/[id]  — update invoice status (mark paid, overdue, etc.)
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

const VALID_STATUSES = ["draft", "sent", "pending_review", "paid", "overdue", "cancelled"] as const;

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

  if (
    typeof body.status === "string" &&
    (VALID_STATUSES as readonly string[]).includes(body.status)
  ) {
    patch.status = body.status;
  }
  if (typeof body.pdf_url === "string") {
    patch.pdf_url = body.pdf_url || null;
  }
  if (typeof body.due_date === "string") {
    patch.due_date = body.due_date || null;
  }
  if (typeof body.total_amd === "number" && body.total_amd > 0) {
    patch.total_amd = body.total_amd;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const db = svc();

  // Capture prior status so we can notify only on transitions
  const { data: prior, error: priorErr } = await db
    .from("invoices")
    .select("status, client_id, total_amd")
    .eq("id", id)
    .maybeSingle();
  if (priorErr) return NextResponse.json({ error: priorErr.message }, { status: 500 });

  const { data, error } = await db
    .from("invoices")
    .update(patch)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

  // Notify client when invoice transitions to "paid"
  if (
    patch.status === "paid" &&
    prior?.status !== "paid" &&
    data.client_id
  ) {
    await db.from("notifications").insert({
      client_id: data.client_id,
      type: "new_invoice",
      title: "Payment confirmed",
      body: `Your invoice for ${Number(data.total_amd ?? 0).toLocaleString()} AMD has been marked as paid.`,
      action_url: "/dashboard/billing",
      is_read: false,
    });
  }

  return NextResponse.json(data);
}
