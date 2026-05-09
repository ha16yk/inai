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

const VALID_STAGES = ["prospecting", "qualification", "proposal", "negotiation", "closed_won", "closed_lost"] as const;
type DealStage = typeof VALID_STAGES[number];

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { data, error } = await svc()
    .from("crm_deals")
    .select("id, title, stage, value, currency, probability, expected_close, notes, contact_id, lead_id, created_at")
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
    title?: string;
    stage?: DealStage;
    value?: number;
    currency?: string;
    probability?: number;
    expected_close?: string;
    notes?: string;
    contact_id?: string;
    lead_id?: string;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const title = body.title?.trim();
  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const stage: DealStage = VALID_STAGES.includes(body.stage as DealStage)
    ? (body.stage as DealStage)
    : "prospecting";

  const probability = typeof body.probability === "number"
    ? Math.max(0, Math.min(100, Math.round(body.probability)))
    : null;

  const { data, error } = await svc()
    .from("crm_deals")
    .insert({
      title,
      stage,
      value:          typeof body.value === "number" ? body.value : null,
      currency:       body.currency?.trim() || "AMD",
      probability,
      expected_close: body.expected_close || null,
      notes:          body.notes?.trim()   || null,
      contact_id:     body.contact_id      || null,
      lead_id:        body.lead_id         || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
