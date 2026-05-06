/**
 * PATCH /api/developer/projects/[id]
 * Developer updates the stage / stage_description of their assigned project.
 * Triggers the project_stage_change DB trigger which auto-creates a client
 * notification (migration 018) and an activity_log entry.
 */

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { logActivity } from "@/lib/activity";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_STAGES = ["development", "testing", "client_review", "live", "maintenance"] as const;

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
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = svc();
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["developer", "admin"].includes(profile.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 2_048) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Verify dev owns this project (admins bypass)
  if (profile.role !== "admin") {
    const { data: project } = await db
      .from("projects")
      .select("id, developer_id")
      .eq("id", id)
      .maybeSingle();
    if (!project || project.developer_id !== user.id) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  const updates: Record<string, unknown> = {};
  if (typeof body.stage === "string" && (VALID_STAGES as readonly string[]).includes(body.stage)) {
    updates.stage = body.stage;
  }
  if (typeof body.stage_description === "string") {
    updates.stage_description = body.stage_description.trim().slice(0, 2000) || null;
  }
  if (typeof body.estimated_completion === "string" || body.estimated_completion === null) {
    updates.estimated_completion = body.estimated_completion || null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const { data: prior } = await db
    .from("projects")
    .select("stage, client_id, solution_name")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await db
    .from("projects")
    .update(updates)
    .eq("id", id)
    .select("id, stage, solution_name, client_id, stage_description, estimated_completion")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Log to client activity feed if stage changed
  if (
    typeof updates.stage === "string" &&
    updates.stage !== prior?.stage &&
    data?.client_id
  ) {
    void logActivity({
      clientId:   data.client_id,
      actorId:    user.id,
      action:     `Stage "${prior?.solution_name ?? data.solution_name ?? "your project"}" → ${(updates.stage as string).replace("_", " ")}`,
      entityType: "project",
      entityId:   data.id,
      metadata:   { from: prior?.stage, to: updates.stage },
    });
  }

  return NextResponse.json(data);
}
