/**
 * GET  /api/admin/dev-chat/[devId]  — load conversation with a developer
 * POST /api/admin/dev-chat/[devId]  — send a message to a developer
 */

import { NextRequest, NextResponse } from "next/server";
import { isOwnedPath, withSignedMedia } from "@/lib/storage/chat-media";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ devId: string }> }) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { devId } = await params;
  if (!UUID_RE.test(devId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const db = svc();
  const { data, error } = await db
    .from("dev_messages")
    .select("id, developer_id, sender_role, content, read_at, created_at")
    .eq("developer_id", devId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Mark developer messages as read by admin
  void db
    .from("dev_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("developer_id", devId)
    .eq("sender_role", "developer")
    .is("read_at", null);

  return NextResponse.json(await withSignedMedia(db, data ?? []));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ devId: string }> }) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  const { userId: adminId } = guard;

  const { devId } = await params;
  if (!UUID_RE.test(devId)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const content   = typeof body.content    === "string" ? body.content.trim().slice(0, 4000) : null;
  const media_path = typeof body.media_path === "string" ? body.media_path.slice(0, 500) : null;
  // Uploads land under `${uploader id}/`, so a path outside the caller's own
  // prefix references somebody else's file.
  if (media_path && !isOwnedPath(media_path, adminId)) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 403 });
  }
  const media_type = ["image", "file", "video"].includes(body.media_type as string)
    ? (body.media_type as string) : null;

  if (!content && !media_path) return NextResponse.json({ error: "content or media_path required" }, { status: 400 });

  const { data, error } = await svc()
    .from("dev_messages")
    .insert({ developer_id: devId, sender_id: adminId, sender_role: "admin", content, media_path, media_type })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const [withUrl] = await withSignedMedia(svc(), [data]);
  return NextResponse.json(withUrl);
}
