/**
 * GET  /api/developer/jobs  — Tasks from the developer's clients' projects
 * PATCH /api/developer/jobs  — Update a task's status
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

async function getDevUser() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (!profile || !["developer", "admin"].includes(profile.role as string)) return null;
  return user;
}

function svcClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const svc = svcClient();

  // Run clients + emails in parallel (email not in profiles table)
  const [{ data: clients }, { data: usersData }] = await Promise.all([
    svc.from("profiles").select("id, full_name, company_name").eq("assigned_developer_id", user.id),
    svc.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  if (!clients?.length) return NextResponse.json([]);

  const emailMap: Record<string, string> = {};
  for (const u of usersData?.users ?? []) emailMap[u.id] = u.email ?? "";

  const clientMap = Object.fromEntries(clients.map(c => [c.id, { ...c, email: emailMap[c.id] ?? "" }]));
  const clientIds = clients.map(c => c.id);

  const { data: projects } = await svc
    .from("projects")
    .select("id, client_id, solution_name, stage")
    .in("client_id", clientIds);

  if (!projects?.length) return NextResponse.json([]);

  const projectMap = Object.fromEntries(projects.map(p => [p.id, p]));
  const projectIds = projects.map(p => p.id);

  const { data: tasks } = await svc
    .from("tasks")
    .select("id, project_id, title, description, status, priority, due_date, checklist, created_at, updated_at")
    .in("project_id", projectIds)
    .order("created_at", { ascending: false });

  const result = (tasks ?? []).map(t => {
    const project = projectMap[t.project_id];
    return {
      ...t,
      project: project
        ? { id: t.project_id, name: project.solution_name, stage: project.stage }
        : null,
      client: project ? (clientMap[project.client_id] ?? null) : null,
    };
  });

  return NextResponse.json(result);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(req: NextRequest) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 1_024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: { task_id?: string; status?: string };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { task_id, status } = body;

  if (!task_id || !status) return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  if (!UUID_RE.test(task_id)) return NextResponse.json({ error: "Invalid task_id" }, { status: 400 });
  if (!["todo", "in_progress", "done"].includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const svc = svcClient();

  // Verify the task belongs to this developer's clients
  const { data: clients } = await svc
    .from("profiles")
    .select("id")
    .eq("assigned_developer_id", user.id);
  const clientIds = (clients ?? []).map(c => c.id);

  const { data: projects } = await svc
    .from("projects")
    .select("id")
    .in("client_id", clientIds);
  const projectIds = (projects ?? []).map(p => p.id);

  const { data: task } = await svc
    .from("tasks")
    .select("id, project_id")
    .eq("id", task_id)
    .single();

  if (!task || !projectIds.includes(task.project_id)) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const { error } = await svc
    .from("tasks")
    .update({ status })
    .eq("id", task_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
