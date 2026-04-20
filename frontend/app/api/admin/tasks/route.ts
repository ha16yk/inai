import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

const ALLOWED_COLUMNS = ["todo", "in_progress", "review", "done"] as const;

async function adminSupabase() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

// Layer 4 — Admin authentication required
export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const supabase = await adminSupabase();
  const { data, error } = await supabase
    .from("admin_tasks")
    .select("*, leads(name, company)")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json([], { status: 200 });
  return NextResponse.json(data ?? []);
}

// Layer 4 + Layer 11 — Admin auth + input validation
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: { title?: unknown; column?: unknown; lead_id?: unknown };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Layer 11 — Validate and whitelist inputs
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : null;
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const column = typeof body.column === "string" && (ALLOWED_COLUMNS as readonly string[]).includes(body.column)
    ? body.column
    : "todo";

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const lead_id = typeof body.lead_id === "string" && UUID_RE.test(body.lead_id) ? body.lead_id : null;

  const supabase = await adminSupabase();
  const { data, error } = await supabase
    .from("admin_tasks")
    .insert({ title, column, checklist: [], lead_id })
    .select("*, leads(name, company)")
    .single();

  if (error) return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  return NextResponse.json(data);
}
