/**
 * POST /api/admin/assign-developer
 *
 * Assigns a developer to a client.
 * Body: { client_id: string, developer_id: string | null }
 * Pass developer_id: null to unassign.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 1_024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: { client_id?: string; developer_id?: string | null };
  try { body = await req.json() as typeof body; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  // Validate IDs are well-formed UUIDs
  if (body.client_id && !UUID_RE.test(body.client_id)) {
    return NextResponse.json({ error: "Invalid client_id" }, { status: 400 });
  }
  if (body.developer_id && !UUID_RE.test(body.developer_id)) {
    return NextResponse.json({ error: "Invalid developer_id" }, { status: 400 });
  }
  const { client_id, developer_id } = body;
  if (!client_id) return NextResponse.json({ error: "client_id required" }, { status: 400 });

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  // Verify developer exists and has developer role (if not null)
  if (developer_id) {
    const { data: dev, error: devErr } = await svc.from("profiles").select("role").eq("id", developer_id).single();
    if (devErr) return NextResponse.json({ error: devErr.message }, { status: 500 });
    if (!dev || dev.role !== "developer") {
      return NextResponse.json({ error: "User is not a developer" }, { status: 400 });
    }
  }

  const { error } = await svc
    .from("profiles")
    .update({ assigned_developer_id: developer_id ?? null })
    .eq("id", client_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (developer_id) {
    await svc.from("notifications").insert({
      // `client_id` is the column, and it is NOT NULL — this insert used
      // `user_id`, which does not exist, so the developer was never notified.
      client_id: developer_id,
      type: "client_assigned",
      title: "New client assigned",
      body: "An admin assigned a new client to you.",
      action_url: "/developer/clients",
    });
  }

  return NextResponse.json({ ok: true });
}
