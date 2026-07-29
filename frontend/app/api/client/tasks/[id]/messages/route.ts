import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getUser() {
  const c = await cookies();

  // Verify the JWT locally; only fall back to gotrue for an expired-but-refreshable session.
  const verified = await verifySessionFromCookies(c.getAll());
  if (verified) return { id: verified.userId };

  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => c.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await client.auth.getUser();
  return user;
}

async function svc() {
  const c = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => c.getAll(), setAll: () => {} } },
  );
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json([], { status: 200 });

  const db = await svc();
  // Verify this task belongs to this client
  const { data: task, error: taskErr } = await db.from("client_tasks").select("id").eq("id", id).eq("client_id", user.id).single();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await db
    .from("task_messages")
    .select("id, sender_role, content, created_at, profiles!sender_id(full_name)")
    .eq("task_id", id)
    .order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const db = await svc();
  const { data: task, error: taskErr } = await db.from("client_tasks").select("id").eq("id", id).eq("client_id", user.id).single();
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const content = typeof body.content === "string" ? body.content.trim().slice(0, 4000) : null;
  if (!content) return NextResponse.json({ error: "content required" }, { status: 400 });

  const { data, error } = await db
    .from("task_messages")
    .insert({ task_id: id, sender_id: user.id, sender_role: "client", content })
    .select("id, sender_role, content, created_at")
    .single();
  if (error) return NextResponse.json({ error: "Failed to send" }, { status: 500 });
  return NextResponse.json(data);
}
