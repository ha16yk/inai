/**
 * POST /api/billing/invoices/[id]/proof
 *
 * Called by the client payment page after uploading a bank-transfer screenshot
 * to Supabase Storage. Verifies the invoice belongs to the signed-in user, then
 * stamps `payment_proof_url` + flips status to `pending_review` using the
 * service role (so it bypasses the client RLS guard trigger).
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getUser() {
  const c = await cookies();

  // Fast path: verify the JWT locally; gotrue only handles the refreshable case.
  const verified = await verifySessionFromCookies(c.getAll());
  if (verified) return { id: verified.userId };

  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => c.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await client.auth.getUser();
  return user;
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ detail: "Payload too large" }, { status: 413 });
  }

  const user = await getUser();
  if (!user) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ detail: "Invalid invoice id" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ detail: "Invalid request body" }, { status: 400 });
  }

  const proofPath = typeof body.proof_path === "string" ? body.proof_path.trim() : "";
  const owned = proofPath.startsWith(`proofs/${user.id}/`) && !proofPath.includes("..");
  if (!owned || proofPath.length > 500) {
    return NextResponse.json({ detail: "Invalid proof_path" }, { status: 400 });
  }

  const db = svc();

  // Verify the invoice belongs to this client and is in a payable state
  const { data: invoice, error: invoiceErr } = await db
    .from("invoices")
    .select("id, client_id, status")
    .eq("id", id)
    .single();
  if (invoiceErr) return NextResponse.json({ error: invoiceErr.message }, { status: 500 });

  if (!invoice || invoice.client_id !== user.id) {
    return NextResponse.json({ detail: "Invoice not found" }, { status: 404 });
  }
  if (!["sent", "overdue", "pending_review"].includes(invoice.status as string)) {
    return NextResponse.json(
      { detail: `Cannot submit proof for invoice in '${invoice.status}' state` },
      { status: 400 },
    );
  }

  const { error } = await db
    .from("invoices")
    .update({
      payment_proof_url: proofPath,
      status: "pending_review",
    })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ detail: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
