/**
 * PATCH /api/admin/projects/[id]  — update stage, assign developer, set deadline
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isUuid, badRequest } from "@/lib/security/validate";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

const VALID_STAGES = ["development", "testing", "client_review", "live", "maintenance"];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const patch: Record<string, unknown> = {};

  if (typeof body.stage === "string" && VALID_STAGES.includes(body.stage)) {
    patch.stage = body.stage;
  }
  if (typeof body.stage_description === "string") {
    patch.stage_description = body.stage_description.trim() || null;
  }
  if (typeof body.developer_id === "string" || body.developer_id === null) {
    patch.developer_id = body.developer_id || null;
  }
  if (typeof body.deadline === "string" || body.deadline === null) {
    patch.deadline = body.deadline || null;
  }
  if (typeof body.estimated_completion === "string" || body.estimated_completion === null) {
    patch.estimated_completion = body.estimated_completion || null;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
  }

  const db = svc();

  // Capture prior stage to detect transitions
  const { data: prior, error: priorErr } = await db
    .from("projects")
    .select("stage, client_id, solution_name")
    .eq("id", id)
    .maybeSingle();
  if (priorErr) return NextResponse.json({ error: priorErr.message }, { status: 500 });

  const { data, error } = await db
    .from("projects")
    .update(patch)
    .eq("id", id)
    .select(`
      *,
      client:profiles!client_id(id, full_name, company_name),
      developer:profiles!developer_id(id, full_name)
    `)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  // Notify client on stage transitions
  if (
    typeof patch.stage === "string" &&
    patch.stage !== prior?.stage &&
    data.client_id
  ) {
    const stageLabels: Record<string, string> = {
      development:   "Development",
      testing:       "Testing",
      client_review: "Client review",
      live:          "Live",
      maintenance:   "Maintenance",
    };
    const label = stageLabels[patch.stage as string] ?? patch.stage;
    await db.from("notifications").insert({
      client_id: data.client_id,
      type: "stage_change",
      title: `Project moved to ${label}`,
      body: `"${data.solution_name ?? prior?.solution_name ?? "Your project"}" is now in the ${label.toLowerCase()} stage.`,
      action_url: "/dashboard",
      is_read: false,
    });
  }

  return NextResponse.json(data);
}
