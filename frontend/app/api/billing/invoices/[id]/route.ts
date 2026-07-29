/**
 * GET /api/billing/invoices/[id]
 * Returns a single invoice for the authenticated client.
 * Uses service role to bypass RLS schema-cache issues.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getUser() {
  const c = await cookies();

  // Verify the JWT locally; gotrue only for an expired-but-refreshable session.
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

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  if (!id || !UUID_RE.test(id))
    return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });

  const { data, error } = await svc()
    .from("invoices")
    .select("id, period_start, period_end, due_date, total_amd, status, solution_name, pdf_url, payment_proof_url")
    .eq("id", id)
    .eq("client_id", user.id)
    .single();

  if (error || !data)
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

  return NextResponse.json(data);
}
