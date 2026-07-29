/**
 * GET  /api/dashboard/chat        — load client's support messages
 * POST /api/dashboard/chat        — send a message as client
 *
 * Uses service role to bypass RLS insert+select issues on anon client.
 */

import { NextRequest, NextResponse } from "next/server";
import { isOwnedPath, withSignedMedia } from "@/lib/storage/chat-media";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

async function getClientUser(): Promise<{ id: string } | null> {
  const cookieStore = await cookies();
  // Verify the JWT locally; only fall back to gotrue when that fails.
  const verified = await verifySessionFromCookies(cookieStore.getAll());
  if (verified) return { id: verified.userId };

  const userClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return null;
  return user;
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  const user = await getClientUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = svc();
  const { data, error } = await db
    .from("support_messages")
    .select("id, client_id, role, content, media_url, media_path, media_type, read_at, sender_id, created_at")
    .eq("client_id", user.id)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Mint fresh signed URLs from the stored paths. Persisted URLs expire; paths
  // do not.
  const signed = await withSignedMedia(db, data ?? []);

  // Mark developer/agent messages as read
  void db
    .from("support_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("client_id", user.id)
    .in("role", ["developer", "agent"])
    .is("read_at", null);

  return NextResponse.json(signed);
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const user = await getClientUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const content   = typeof body.content   === "string" ? body.content.trim().slice(0, 4000) : null;
  const media_path = typeof body.media_path === "string" ? body.media_path.slice(0, 500) : null;
  const media_type = ["image", "file", "video"].includes(body.media_type as string)
    ? (body.media_type as string) : null;

  if (!content && !media_path) {
    return NextResponse.json({ error: "content or media_path required" }, { status: 400 });
  }
  // The client used to be trusted to echo back any media string it liked. The
  // upload route writes `${user.id}/<name>`, so anything outside the caller's
  // own prefix is a reference to somebody else's file.
  if (media_path && !isOwnedPath(media_path, user.id)) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 403 });
  }

  const db = svc();
  // Only include optional columns when they have values — avoids errors if older migrations
  // haven't added these columns yet.
  const payload: Record<string, unknown> = { client_id: user.id, role: "client", content };
  if (media_path) payload.media_path = media_path;
  if (media_type) payload.media_type = media_type;
  // sender_id added by migration 020 — include only when column likely exists (non-null value is safe signal)
  payload.sender_id = user.id;

  const { data, error } = await db
    .from("support_messages")
    .insert(payload)
    .select("id, client_id, role, content, media_url, media_path, media_type, read_at, sender_id, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const [withUrl] = await withSignedMedia(db, [data]);
  return NextResponse.json(withUrl);
}
