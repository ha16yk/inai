import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: async () => (await cookies()).getAll(), setAll: () => {} } },
  );
}

const VALID_STATUSES = ["draft", "confirmed", "in_production", "shipped", "delivered", "cancelled"] as const;
type OrderStatus = typeof VALID_STATUSES[number];

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { data, error } = await svc()
    .from("orders")
    .select("id, order_number, client_name, client_email, status, total_amount, currency, notes, lead_id, created_at")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: {
    order_number?: string;
    client_name?: string;
    client_email?: string;
    status?: OrderStatus;
    total_amount?: number;
    currency?: string;
    notes?: string;
    lead_id?: string;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const client_name  = body.client_name?.trim();
  const client_email = body.client_email?.trim();
  if (!client_name || !client_email) {
    return NextResponse.json({ error: "client_name and client_email required" }, { status: 400 });
  }

  const status: OrderStatus = VALID_STATUSES.includes(body.status as OrderStatus)
    ? (body.status as OrderStatus)
    : "draft";

  const total_amount = typeof body.total_amount === "number" && body.total_amount >= 0
    ? body.total_amount
    : 0;

  const order_number = body.order_number?.trim() || `ORD-${Date.now()}`;

  const { data, error } = await svc()
    .from("orders")
    .insert({
      order_number,
      client_name,
      client_email,
      status,
      total_amount,
      currency: body.currency?.trim() || "AMD",
      notes:    body.notes?.trim()    || null,
      lead_id:  body.lead_id          || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
