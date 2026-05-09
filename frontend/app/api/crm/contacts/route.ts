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
    .from("crm_contacts")
    .select("id, name, email, phone, company, position, tags, notes, created_at")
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
    email?: string;
    phone?: string;
    company?: string;
    position?: string;
    tags?: string[];
    notes?: string;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const tags = Array.isArray(body.tags)
    ? body.tags.filter((t): t is string => typeof t === "string").map(t => t.trim()).filter(Boolean)
    : [];

  const { data, error } = await svc()
    .from("crm_contacts")
    .insert({
      name,
      email:    body.email?.trim()    || null,
      phone:    body.phone?.trim()    || null,
      company:  body.company?.trim()  || null,
      position: body.position?.trim() || null,
      tags,
      notes:    body.notes?.trim()    || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
