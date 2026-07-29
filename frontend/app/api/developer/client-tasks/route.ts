/**
 * GET  /api/developer/client-tasks  — Tasks assigned to this developer
 * PATCH /api/developer/client-tasks  — Update a task's status
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const STATUSES = ["todo", "in_progress", "review", "done"] as const;
const UUID_RE  = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const { data: profile } = await svc
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();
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

export async function GET() {
  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = svc();
  // Run tasks + user emails in parallel (email not in profiles table)
  const [{ data: tasks }, { data: usersData }] = await Promise.all([
    db.from("client_tasks")
      .select("*, profiles!client_id(id, full_name, company_name)")
      .eq("developer_id", user.id)
      .order("created_at", { ascending: false }),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const emailMap: Record<string, string> = {};
  for (const u of usersData?.users ?? []) emailMap[u.id] = u.email ?? "";

  const response = NextResponse.json((tasks ?? []).map(t => ({
    ...t,
    profiles: t.profiles ? { ...t.profiles, email: emailMap[(t.profiles as { id?: string }).id ?? ""] ?? "" } : null,
  })));
  response.headers.set("Cache-Control", "private, max-age=15, stale-while-revalidate=30");
  return response;
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 300) : null;
  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const clientId = typeof body.client_id === "string" && UUID_RE.test(body.client_id)
    ? body.client_id : null;
  if (!clientId) return NextResponse.json({ error: "valid client_id required" }, { status: 400 });

  const db = svc();

  // Verify client is assigned to this developer
  const { data: clientProfile, error: clientProfileErr } = await db
    .from("profiles")
    .select("id")
    .eq("id", clientId)
    .eq("assigned_developer_id", user.id)
    .single();
  if (clientProfileErr) return NextResponse.json({ error: clientProfileErr.message }, { status: 500 });
  if (!clientProfile) return NextResponse.json({ error: "Client not assigned to you" }, { status: 403 });

  const record = {
    title,
    description: typeof body.description === "string" ? body.description.slice(0, 3000) : null,
    status: typeof body.status === "string" && (STATUSES as readonly string[]).includes(body.status)
      ? body.status : "todo",
    priority: (["low", "medium", "high"] as const).includes(body.priority as "low" | "medium" | "high")
      ? body.priority as string : "medium",
    client_id: clientId,
    developer_id: user.id,
    due_date: typeof body.due_date === "string" ? body.due_date : null,
  };

  const { data, error } = await db
    .from("client_tasks")
    .insert(record)
    .select("*, profiles!client_id(full_name)")
    .single();

  if (error) return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  return NextResponse.json({ ...data, profiles: data?.profiles ?? null });
}

export async function PATCH(req: NextRequest) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 1_024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const user = await getDevUser();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const id     = typeof body.id === "string" ? body.id : null;
  const status = typeof body.status === "string" ? body.status : null;

  if (!id || !UUID_RE.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  if (!status || !(STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const db = svc();
  // Verify task is assigned to this developer
  const { data: task, error: taskErr } = await db
    .from("client_tasks")
    .select("id")
    .eq("id", id)
    .eq("developer_id", user.id)
    .single();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { error } = await db
    .from("client_tasks")
    .update({ status })
    .eq("id", id);

  if (error) return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
