import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

const STATUSES  = ["todo","in_progress","review","done"] as const;
const PRIORITIES = ["low","medium","high"] as const;
const UUID_RE   = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const devId = searchParams.get("developer_id");

  let tasksQuery = db.from("client_tasks")
    .select("id, title, description, status, priority, client_id, lead_id, developer_id, due_date, created_at")
    .order("created_at", { ascending: false });
  if (devId && UUID_RE.test(devId)) {
    tasksQuery = tasksQuery.eq("developer_id", devId);
  }

  // Run all queries in parallel — profiles join only uses full_name (email not in profiles table)
  const [{ data: tasks, error }, { data: devProfiles }, { data: usersData }] = await Promise.all([
    tasksQuery,
    db.from("profiles").select("id, full_name").eq("role", "developer"),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!tasks?.length) return NextResponse.json([]);

  // Build email + name maps
  const emailMap: Record<string, string> = {};
  for (const u of usersData?.users ?? []) emailMap[u.id] = u.email ?? "";

  // Collect all unique client_ids to fetch names
  const clientIds = [...new Set((tasks ?? []).map(t => t.client_id).filter(Boolean))];
  const { data: clientProfiles } = clientIds.length > 0
    ? await db.from("profiles").select("id, full_name").in("id", clientIds)
    : { data: [] };
  const clientNameMap: Record<string, string | null> = {};
  for (const p of clientProfiles ?? []) clientNameMap[p.id] = p.full_name;

  const devMap: Record<string, { id: string; full_name: string | null; email: string }> = {};
  for (const d of devProfiles ?? []) devMap[d.id] = { id: d.id, full_name: d.full_name, email: emailMap[d.id] ?? "" };

  const response = NextResponse.json(tasks.map(t => ({
    ...t,
    profiles: t.client_id
      ? { full_name: clientNameMap[t.client_id] ?? null, email: emailMap[t.client_id] ?? "" }
      : null,
    developer: t.developer_id ? (devMap[t.developer_id] ?? null) : null,
  })));
  response.headers.set("Cache-Control", "private, max-age=15, stale-while-revalidate=30");
  return response;
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 300) : null;
  if (!title) return NextResponse.json({ error: "title required" }, { status: 400 });

  const record = {
    title,
    description: typeof body.description === "string" ? body.description.slice(0, 3000) : null,
    status: typeof body.status === "string" && (STATUSES as readonly string[]).includes(body.status) ? body.status : "todo",
    priority: typeof body.priority === "string" && (PRIORITIES as readonly string[]).includes(body.priority) ? body.priority : "medium",
    client_id: typeof body.client_id === "string" && UUID_RE.test(body.client_id) ? body.client_id : null,
    lead_id: typeof body.lead_id === "string" && UUID_RE.test(body.lead_id) ? body.lead_id : null,
    developer_id: typeof body.developer_id === "string" && UUID_RE.test(body.developer_id) ? body.developer_id : null,
    due_date: typeof body.due_date === "string" ? body.due_date : null,
  };

  const db = svc();
  const { data, error } = await db
    .from("client_tasks")
    .insert(record)
    .select("id, title, description, status, priority, client_id, lead_id, developer_id, due_date, created_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Enrich with profile name + email if client_id present
  let clientName: string | null = null;
  let clientEmail = "";
  if (data?.client_id) {
    const [{ data: prof }, { data: u }] = await Promise.all([
      db.from("profiles").select("full_name").eq("id", data.client_id).single(),
      db.auth.admin.getUserById(data.client_id).catch(() => ({ data: null })),
    ]);
    clientName = prof?.full_name ?? null;
    clientEmail = (u as { user?: { email?: string } } | null)?.user?.email ?? "";
  }
  return NextResponse.json({
    ...data,
    profiles: clientName !== null || clientEmail ? { full_name: clientName, email: clientEmail } : null,
  });
}
