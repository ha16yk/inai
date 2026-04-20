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

// Layer 4 + Layer 11 — Admin auth + whitelist fields to prevent mass assignment
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Only allow specific, known-safe fields to be updated
  const allowed: Record<string, unknown> = {};
  if (typeof body.title === "string") {
    allowed.title = body.title.trim().slice(0, 200);
  }
  if (typeof body.column === "string" && (ALLOWED_COLUMNS as readonly string[]).includes(body.column)) {
    allowed.column = body.column;
  }
  if (Array.isArray(body.checklist)) {
    // Validate each item: must be { text: string, done: boolean }
    allowed.checklist = body.checklist
      .filter((item): item is Record<string, unknown> => item !== null && typeof item === "object" && !Array.isArray(item))
      .slice(0, 100)
      .map((item) => ({
        text: typeof item.text === "string" ? item.text.slice(0, 200) : "",
        done: Boolean(item.done),
      }));
  }
  if (typeof body.description === "string") {
    allowed.description = body.description.slice(0, 2000);
  }

  if (Object.keys(allowed).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const supabase = await adminSupabase();
  const { error } = await supabase
    .from("admin_tasks")
    .update(allowed)
    .eq("id", id);

  if (error) return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// Layer 4 — Admin authentication required
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }
  const supabase = await adminSupabase();
  const { error } = await supabase.from("admin_tasks").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Failed to delete task" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
