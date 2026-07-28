/**
 * GET  /api/admin/solution-assignments  — list all assignments with joins
 * POST /api/admin/solution-assignments  — create a new assignment
 *        optionally spawns a project if create_project=true
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createNotification } from "@/lib/notifications";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const db = svc();
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("client_id");
  const solutionId = searchParams.get("solution_id");

  let query = db
    .from("solution_assignments")
    .select(`
      id, client_id, project_id, solution_id, billing_cycle, price_amd, status, start_date, next_billing_date, notes, created_at,
      solution:solutions(id, title_en, slug, category),
      client:profiles!client_id(id, full_name, company_name),
      project:projects!solution_assignments_project_id_fkey(id, solution_name, stage, deadline, developer_id, developer:profiles!developer_id(id, full_name))
    `)
    .order("created_at", { ascending: false })
    .limit(200);

  if (clientId) query = query.eq("client_id", clientId);
  if (solutionId) query = query.eq("solution_id", solutionId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  const solution_id = typeof body.solution_id === "string" ? body.solution_id : "";
  const client_id   = typeof body.client_id   === "string" ? body.client_id   : "";
  if (!solution_id) return NextResponse.json({ error: "solution_id is required" }, { status: 400 });
  if (!client_id)   return NextResponse.json({ error: "client_id is required"   }, { status: 400 });

  const billing_cycle = typeof body.billing_cycle === "string" &&
    ["monthly", "annual", "one_time"].includes(body.billing_cycle)
    ? body.billing_cycle : "monthly";

  const price_amd = typeof body.price_amd === "number" && body.price_amd >= 0
    ? Math.round(body.price_amd) : 0;

  const start_date = typeof body.start_date === "string" ? body.start_date : new Date().toISOString().slice(0, 10);

  // Compute next billing date
  let next_billing_date: string | null = null;
  const d = new Date(start_date);
  if (billing_cycle === "monthly") {
    d.setMonth(d.getMonth() + 1);
    next_billing_date = d.toISOString().slice(0, 10);
  } else if (billing_cycle === "annual") {
    d.setFullYear(d.getFullYear() + 1);
    next_billing_date = d.toISOString().slice(0, 10);
  }

  const create_project = body.create_project === true;
  const developer_id = typeof body.developer_id === "string" && body.developer_id ? body.developer_id : null;
  const notes = typeof body.notes === "string" ? body.notes.trim() || null : null;

  const db = svc();

  // Fetch solution title for project name
  let solution_title = "";
  if (create_project) {
    const { data: sol, error: solErr } = await db.from("solutions").select("title_en").eq("id", solution_id).single();
    if (solErr) return NextResponse.json({ error: solErr.message }, { status: 500 });
    solution_title = sol?.title_en ?? "New Project";
  }

  // Create project first if requested
  let project_id: string | null = null;
  if (create_project) {
    const projectData: Record<string, unknown> = {
      client_id,
      solution_name: solution_title,
      stage: "development",
      stage_description: "Project created from solution assignment.",
    };
    if (developer_id) projectData.developer_id = developer_id;

    const { data: proj, error: projErr } = await db
      .from("projects")
      .insert(projectData)
      .select("id")
      .single();
    if (projErr) return NextResponse.json({ error: projErr.message }, { status: 500 });
    project_id = proj.id as string;
  }

  // Create assignment
  const { data, error } = await db
    .from("solution_assignments")
    .insert({
      solution_id,
      client_id,
      project_id,
      billing_cycle,
      price_amd,
      status: "active",
      start_date,
      next_billing_date,
      notes,
    })
    .select(`
      *,
      solution:solutions(id, title_en, slug, category),
      client:profiles!client_id(id, full_name, company_name),
      project:projects!solution_assignments_project_id_fkey(id, solution_name, stage, deadline, developer_id, developer:profiles!developer_id(id, full_name))
    `)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // If we created a project, link it back to the assignment
  if (project_id && data) {
    await db.from("projects").update({ assignment_id: (data as { id: string }).id }).eq("id", project_id);
  }

  // Notify client about new solution assigned (fire-and-forget)
  void createNotification(client_id, {
    type:    "solution",
    title:   "New Solution Assigned",
    message: `A new solution "${solution_title}" has been created for you.`,
    link:    "/dashboard/solutions",
  });

  // Notify developer if one was assigned
  if (developer_id) {
    void createNotification(developer_id, {
      type:    "project",
      title:   "New Project Assigned",
      message: `You have been assigned to "${solution_title}".`,
      link:    "/developer/projects",
    });
  }

  return NextResponse.json(data, { status: 201 });
}
