/**
 * GET  /api/developer/chat?clientId=<uuid>  — load support messages for a client
 * POST /api/developer/chat                  — send a message to a client
 *
 * Uses service role so RLS can't block legitimate developer operations.
 * Auth check: must be a developer AND assigned to the target client.
 */

import { NextRequest, NextResponse } from "next/server";
import { isOwnedPath, withSignedMedia } from "@/lib/storage/chat-media";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getDevUser() {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const userClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await userClient.auth.getUser();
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
  return { user: { id: userId }, svc };
}

export async function GET(req: NextRequest) {
  const auth = await getDevUser();
  if (!auth) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { user, svc } = auth;

  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");
  if (!clientId || !UUID_RE.test(clientId)) {
    return NextResponse.json({ error: "clientId required" }, { status: 400 });
  }

  // Verify developer is assigned to this client
  const { data: clientProfile, error: clientProfileErr } = await svc
    .from("profiles")
    .select("id")
    .eq("id", clientId)
    .eq("assigned_developer_id", user.id)
    .maybeSingle();
  if (clientProfileErr) return NextResponse.json({ error: clientProfileErr.message }, { status: 500 });
  if (!clientProfile) return NextResponse.json({ error: "Not assigned to this client" }, { status: 403 });

  const { data, error } = await svc
    .from("support_messages")
    .select("id, client_id, role, content, media_url, media_path, media_type, read_at, sender_id, created_at")
    .eq("client_id", clientId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await svc
    .from("support_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("client_id", clientId)
    .eq("role", "client")
    .is("read_at", null);

  return NextResponse.json(await withSignedMedia(svc, data ?? []));
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const auth = await getDevUser();
  if (!auth) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { user, svc } = auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const clientId = typeof body.client_id === "string" ? body.client_id : null;
  if (!clientId || !UUID_RE.test(clientId)) {
    return NextResponse.json({ error: "client_id required" }, { status: 400 });
  }

  // Verify developer is assigned to this client
  const { data: clientProfile, error: clientProfileErr } = await svc
    .from("profiles")
    .select("id")
    .eq("id", clientId)
    .eq("assigned_developer_id", user.id)
    .maybeSingle();
  if (clientProfileErr) return NextResponse.json({ error: clientProfileErr.message }, { status: 500 });
  if (!clientProfile) return NextResponse.json({ error: "Not assigned to this client" }, { status: 403 });

  const content   = typeof body.content   === "string" ? body.content.trim().slice(0, 4000) : null;
  const media_path = typeof body.media_path === "string" ? body.media_path.slice(0, 500) : null;
  // Uploads land under `${uploader id}/`, so a path outside the caller's own
  // prefix references somebody else's file.
  if (media_path && !isOwnedPath(media_path, user.id)) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 403 });
  }
  const media_type = ["image", "file", "video"].includes(body.media_type as string)
    ? (body.media_type as string) : null;

  if (!content && !media_path) {
    return NextResponse.json({ error: "content or media_path required" }, { status: 400 });
  }

  const payload: Record<string, unknown> = { client_id: clientId, role: "developer", content, sender_id: user.id };
  if (media_path) payload.media_path = media_path;
  if (media_type) payload.media_type = media_type;

  const { data, error } = await svc
    .from("support_messages")
    .insert(payload)
    .select("id, client_id, role, content, media_url, media_path, media_type, read_at, sender_id, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const [withUrl] = await withSignedMedia(svc, [data]);
  return NextResponse.json(withUrl);
}
