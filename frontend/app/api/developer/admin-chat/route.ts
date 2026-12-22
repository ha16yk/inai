/**
 * GET  /api/developer/admin-chat  — load conversation with admin
 * POST /api/developer/admin-chat  — send a message to admin
 */

import { NextRequest, NextResponse } from "next/server";
import { isOwnedPath, withSignedMedia } from "@/lib/storage/chat-media";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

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
  const { data: profile } = await svc.from("profiles").select("role").eq("id", userId).single();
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
  const { data, error } = await db
    .from("dev_messages")
    .select("id, developer_id, sender_role, content, media_path, media_type, read_at, created_at")
    .eq("developer_id", user.id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await db
    .from("dev_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("developer_id", user.id)
    .eq("sender_role", "admin")
    .is("read_at", null);

  return NextResponse.json(await withSignedMedia(db, data ?? []));
}

export async function POST(req: NextRequest) {
  // Body size limit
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
  const content   = typeof body.content    === "string" ? body.content.trim().slice(0, 4000) : null;
  const media_path = typeof body.media_path === "string" ? body.media_path.slice(0, 500) : null;
  // Uploads land under `${uploader id}/`, so a path outside the caller's own
  // prefix references somebody else's file.
  if (media_path && !isOwnedPath(media_path, user.id)) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 403 });
  }
  const media_type = ["image", "file", "video"].includes(body.media_type as string)
    ? (body.media_type as string) : null;

  if (!content && !media_path) return NextResponse.json({ error: "content or media_path required" }, { status: 400 });

  const { data, error } = await svc()
    .from("dev_messages")
    .insert({ developer_id: user.id, sender_id: user.id, sender_role: "developer", content, media_path, media_type })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const [withUrl] = await withSignedMedia(svc(), [data]);
  return NextResponse.json(withUrl);
}
