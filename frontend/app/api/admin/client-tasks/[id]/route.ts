import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE    = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE    = /^\d{4}-\d{2}-\d{2}$/;  // Layer 18 — ISO date format only
const STATUSES   = ["todo","in_progress","review","done"] as const;
const PRIORITIES = ["low","medium","high"] as const;

/** Validate an ISO date string (YYYY-MM-DD) and ensure it's a real calendar date. */
function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(s);
  return !isNaN(d.getTime()) && s === d.toISOString().slice(0, 10);
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const allowed: Record<string, unknown> = {};
  if (typeof body.title === "string") allowed.title = body.title.trim().slice(0, 300);
  if (typeof body.description === "string") allowed.description = body.description.slice(0, 3000);
  if (typeof body.status === "string" && (STATUSES as readonly string[]).includes(body.status)) allowed.status = body.status;
  if (typeof body.priority === "string" && (PRIORITIES as readonly string[]).includes(body.priority)) allowed.priority = body.priority;
  // Layer 18 — Validate date format before saving to DB
  if (typeof body.due_date === "string") {
    if (!isValidDate(body.due_date)) {
      return NextResponse.json({ error: "Invalid due_date format. Use YYYY-MM-DD." }, { status: 400 });
    }
    allowed.due_date = body.due_date;
  }
  if (body.due_date === null) allowed.due_date = null;
  if (typeof body.client_id === "string" && UUID_RE.test(body.client_id)) allowed.client_id = body.client_id;
  if (body.client_id === null) allowed.client_id = null;
  if (typeof body.developer_id === "string" && UUID_RE.test(body.developer_id)) allowed.developer_id = body.developer_id;
  if (body.developer_id === null) allowed.developer_id = null;

  if (!Object.keys(allowed).length) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  const db = svc();
  const { data, error } = await db.from("client_tasks").update(allowed).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  // When a developer is assigned, wire up the full client↔developer connection
  if (allowed.developer_id && data.client_id) {
    const devIdStr = allowed.developer_id as string;
    const clientIdStr = data.client_id as string;

    const { data: devProfile, error: devProfileErr } = await db.from("profiles").select("full_name").eq("id", devIdStr).single();
    if (devProfileErr) return NextResponse.json({ error: devProfileErr.message }, { status: 500 });
    const devName = devProfile?.full_name ?? "A developer";

    await Promise.all([
      // 1. Notification for client
      db.from("notifications").insert({
        client_id: clientIdStr,
        type: "new_message",
        title: `${devName} is now working on your task`,
        body: `"${data.title}" has been assigned to ${devName}. Open the task to send a message.`,
        is_read: false,
      }),
      // 2. Auto-set assigned_developer_id on the client's profile so direct chat works too
      db.from("profiles")
        .update({ assigned_developer_id: devIdStr })
        .eq("id", clientIdStr)
        .is("assigned_developer_id", null), // only if not already set
      // 3. System message in the task thread
      (async () => {
        const c = await cookies();
        // Verified locally; gotrue only when the local check says no.
        let adminId = (await verifySessionFromCookies(c.getAll()))?.userId ?? null;
        if (!adminId) {
          const userClient = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            { cookies: { getAll: () => c.getAll(), setAll: () => {} } },
          );
          const { data: { user: admin } } = await userClient.auth.getUser();
          adminId = admin?.id ?? null;
        }
        if (adminId) {
          await db.from("task_messages").insert({
            task_id: id,
            sender_id: adminId,
            sender_role: "admin",
            content: `🔔 ${devName} has been assigned to this task and will be in touch shortly.`,
          });
        }
      })(),
    ]).catch(() => {}); // non-critical
  }

  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  const db = svc();
  await db.from("client_tasks").delete().eq("id", id);
  return NextResponse.json({ ok: true });
}
