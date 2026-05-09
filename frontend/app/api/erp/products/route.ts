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

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { data, error } = await svc()
    .from("products")
    .select("id, name, description, sku, price_type, base_price, currency, category, stock_qty, active, created_at")
    .order("created_at", { ascending: true })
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
    name?: string;
    description?: string;
    sku?: string;
    price_type?: "fixed" | "custom";
    base_price?: number;
    currency?: string;
    category?: string;
    stock_qty?: number;
    active?: boolean;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const price_type = body.price_type === "custom" ? "custom" : "fixed";

  const { data, error } = await svc()
    .from("products")
    .insert({
      name:        name.slice(0, 200),
      description: body.description?.trim().slice(0, 2000) || null,
      sku:         body.sku?.trim().toUpperCase() || null,
      price_type,
      base_price:  typeof body.base_price === "number" ? body.base_price : null,
      currency:    body.currency?.trim() || "AMD",
      category:    body.category?.trim() || null,
      stock_qty:   typeof body.stock_qty === "number" ? Math.max(0, Math.floor(body.stock_qty)) : 0,
      active:      body.active !== false,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
