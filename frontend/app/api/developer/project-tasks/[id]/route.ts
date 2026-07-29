/**
 * PATCH /api/developer/project-tasks/[id]
 * Developer updates a task status, description, or checklist on their assigned project.
 * Uses service-role for data queries to bypass RLS.
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["todo", "in_progress", "done"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue for a refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  const db = svc();

  const { data: profile, error: profileErr } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profileErr) return NextResponse.json({ error: profileErr.message }, { status: 500 });

  if (!profile || !["developer", "admin"].includes(profile.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { data: task, error: taskErr } = await db
    .from("tasks")
    .select("id, project_id")
    .eq("id", id)
    .maybeSingle();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });

  if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  const { data: project, error: projectErr } = await db
    .from("projects")
    .select("id")
    .eq("id", task.project_id)
    .eq("developer_id", user.id)
    .maybeSingle();
  if (projectErr) return NextResponse.json({ error: projectErr.message }, { status: 500 });

  if (!project) return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.status === "string" && (STATUSES as readonly string[]).includes(body.status)) {
    updates.status = body.status;
  }
  if (typeof body.priority === "string" && (PRIORITIES as readonly string[]).includes(body.priority)) {
    updates.priority = body.priority;
  }
  if (typeof body.description === "string") {
    updates.description = body.description.slice(0, 2000);
  }
  if (Array.isArray(body.checklist)) {
    updates.checklist = body.checklist;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  updates.updated_at = new Date().toISOString();

  const { data: updated, error } = await db
    .from("tasks")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(updated);
}
