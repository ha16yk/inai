/**
 * GET  /api/admin/projects  — list all projects with client + developer info
 * POST /api/admin/projects  — create a project (admin-initiated)
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

const VALID_STAGES = ["development", "testing", "client_review", "live", "maintenance"];

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { searchParams } = new URL(req.url);
  const clientId    = searchParams.get("client_id");
  const developerId = searchParams.get("developer_id");
  const stage       = searchParams.get("stage");

  const db = svc();
  let query = db
    .from("projects")
    .select(`
      *,
      client:profiles!client_id(id, full_name, company_name),
      developer:profiles!developer_id(id, full_name)
    `)
    .order("created_at", { ascending: false })
    .limit(200);

  if (clientId)    query = query.eq("client_id", clientId);
  if (developerId) query = query.eq("developer_id", developerId);
  if (stage)       query = query.eq("stage", stage);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  const client_id     = typeof body.client_id     === "string" ? body.client_id     : "";
  const solution_name = typeof body.solution_name === "string" ? body.solution_name.trim() : "";
  if (!client_id)     return NextResponse.json({ error: "client_id is required"     }, { status: 400 });
  if (!solution_name) return NextResponse.json({ error: "solution_name is required" }, { status: 400 });

  const stage = typeof body.stage === "string" && VALID_STAGES.includes(body.stage)
    ? body.stage : "development";

  const record: Record<string, unknown> = {
    client_id,
    solution_name,
    stage,
    stage_description: typeof body.stage_description === "string" ? body.stage_description.trim() || null : null,
    estimated_completion: typeof body.estimated_completion === "string" ? body.estimated_completion || null : null,
    deadline:      typeof body.deadline      === "string" ? body.deadline      || null : null,
    developer_id:  typeof body.developer_id  === "string" ? body.developer_id  || null : null,
    assignment_id: typeof body.assignment_id === "string" ? body.assignment_id || null : null,
  };

  const db = svc();
  const { data, error } = await db
    .from("projects")
    .insert(record)
    .select(`
      *,
      client:profiles!client_id(id, full_name, company_name),
      developer:profiles!developer_id(id, full_name)
    `)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data, { status: 201 });
}
