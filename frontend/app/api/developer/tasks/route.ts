/**
 * GET  /api/developer/tasks  — list this developer's personal tasks
 * POST /api/developer/tasks  — create a new personal task
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireDeveloper } from "@/lib/auth/require-developer";

const STATUSES   = ["todo", "in_progress", "done"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  const guard = await requireDeveloper();
  if (guard instanceof NextResponse) return guard;

  const { data, error } = await svc()
    .from("developer_tasks")
    .select("id, developer_id, assigned_by, title, description, status, priority, due_date, created_at")
    .eq("developer_id", guard.userId)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const response = NextResponse.json(data ?? []);
  response.headers.set("Cache-Control", "private, max-age=20, stale-while-revalidate=40");
  return response;
}

export async function POST(req: NextRequest) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const guard = await requireDeveloper();
  if (guard instanceof NextResponse) return guard;

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : null;
  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const status      = (STATUSES as readonly string[]).includes(body.status as string) ? body.status as typeof STATUSES[number] : "todo";
  const priority    = (PRIORITIES as readonly string[]).includes(body.priority as string) ? body.priority as typeof PRIORITIES[number] : "medium";
  const description = typeof body.description === "string" ? body.description.slice(0, 2000) : null;
  const due_date    = typeof body.due_date === "string" && body.due_date ? body.due_date : null;

  const { data, error } = await svc()
    .from("developer_tasks")
    .insert({ developer_id: guard.userId, assigned_by: guard.userId, title, description, status, priority, due_date })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
