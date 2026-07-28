/**
 * GET  /api/admin/developer-tasks/[devId]  — view a developer's tasks
 * POST /api/admin/developer-tasks/[devId]  — assign a new task to a developer
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

const STATUSES   = ["todo", "in_progress", "done"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;
const UUID_RE    = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ devId: string }> }) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { devId } = await params;
  if (!UUID_RE.test(devId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const { data, error } = await svc()
    .from("developer_tasks")
    .select("id, developer_id, assigned_by, title, description, status, priority, due_date, created_at")
    .eq("developer_id", devId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ devId: string }> }) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  const { userId: adminId } = guard;

  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { devId } = await params;
  if (!UUID_RE.test(devId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : null;
  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const status      = (STATUSES   as readonly string[]).includes(body.status   as string) ? body.status   as typeof STATUSES[number]   : "todo";
  const priority    = (PRIORITIES as readonly string[]).includes(body.priority as string) ? body.priority as typeof PRIORITIES[number] : "medium";
  const description = typeof body.description === "string" ? body.description.slice(0, 2000) : null;
  const due_date    = typeof body.due_date === "string" && body.due_date ? body.due_date : null;

  const { data, error } = await svc()
    .from("developer_tasks")
    .insert({ developer_id: devId, assigned_by: adminId, title, description, status, priority, due_date })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ devId: string }> }) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Body size limit
  const cl2 = req.headers.get("content-length");
  if (cl2 && parseInt(cl2, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { devId } = await params;
  if (!UUID_RE.test(devId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const taskId = typeof body.id === "string" ? body.id : null;
  if (!taskId || !UUID_RE.test(taskId)) return NextResponse.json({ error: "Invalid task id" }, { status: 400 });

  const db = svc();
  const { data: task, error: taskErr } = await db.from("developer_tasks").select("id").eq("id", taskId).eq("developer_id", devId).single();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const updates: Record<string, unknown> = {};
  if (typeof body.title       === "string") updates.title       = body.title.trim().slice(0, 200);
  if (typeof body.description === "string") updates.description = body.description.slice(0, 2000);
  if ("due_date" in body)                   updates.due_date    = body.due_date || null;
  if ((STATUSES   as readonly string[]).includes(body.status   as string)) updates.status   = body.status;
  if ((PRIORITIES as readonly string[]).includes(body.priority as string)) updates.priority = body.priority;

  const { error } = await db.from("developer_tasks").update(updates).eq("id", taskId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
