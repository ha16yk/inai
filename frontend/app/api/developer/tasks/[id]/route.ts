/**
 * PATCH  /api/developer/tasks/[id]  — update own task
 * DELETE /api/developer/tasks/[id]  — delete own task
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const STATUSES   = ["todo", "in_progress", "review", "done"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;
const UUID_RE    = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getDevUser() {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    userId = user.id;
  }

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
  const { data: profile } = await svc.from("profiles").select("role").eq("id", userId).single();
  if (!profile || !["developer", "admin"].includes(profile.role as string)) return null;
  return { id: userId };
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const db = svc();
  const { data: task, error: taskErr } = await db.from("developer_tasks").select("id").eq("id", id).eq("developer_id", user.id).maybeSingle();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const updates: Record<string, unknown> = {};
  if (typeof body.title       === "string") updates.title       = body.title.trim().slice(0, 200);
  if (typeof body.description === "string") updates.description = body.description.slice(0, 2000);
  if ("due_date" in body)                   updates.due_date    = body.due_date || null;
  if ((STATUSES   as readonly string[]).includes(body.status   as string)) updates.status   = body.status;
  if ((PRIORITIES as readonly string[]).includes(body.priority as string)) updates.priority = body.priority;

  const { error } = await db.from("developer_tasks").update(updates).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const db = svc();
  const { data: task, error: taskErr } = await db.from("developer_tasks").select("id").eq("id", id).eq("developer_id", user.id).maybeSingle();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { error } = await db.from("developer_tasks").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
