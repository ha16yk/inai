/**
 * GET /api/developer/clients
 *
 * Returns the list of clients assigned to the logged-in developer.
 * Also returns the latest message per client for the inbox preview.
 */

import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

export async function GET() {
  const cookieStore = await cookies();

  // Local JWT verification, with gotrue kept only for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  // Verify developer role and fetch clients in parallel
  const [{ data: profile }, { data: clients }] = await Promise.all([
    svc.from("profiles").select("role").eq("id", userId).single(),
    svc.from("profiles").select("id, full_name, company_name").eq("assigned_developer_id", userId).order("full_name"),
  ]);

  if (!profile || !["developer", "admin"].includes(profile.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!clients?.length) return NextResponse.json([]);

  const clientIds = clients.map((c) => c.id);

  // Fetch emails and messages in parallel
  const [{ data: usersData }, { data: lastMsgs }] = await Promise.all([
    svc.auth.admin.listUsers({ perPage: 1000 }),
    svc.from("support_messages")
      .select("client_id, content, media_type, created_at, role, read_at")
      .in("client_id", clientIds)
      .order("created_at", { ascending: false })
      .limit(clientIds.length * 10),
  ]);

  const emailMap: Record<string, string> = {};
  for (const u of usersData?.users ?? []) {
    emailMap[u.id] = u.email ?? "";
  }

  // Build last-message map
  const lastMap: Record<string, { content: string | null; media_type: string | null; at: string; role: string }> = {};
  const unreadMap: Record<string, number> = {};
  for (const msg of (lastMsgs ?? [])) {
    if (!lastMap[msg.client_id]) {
      lastMap[msg.client_id] = { content: msg.content, media_type: msg.media_type, at: msg.created_at, role: msg.role };
    }
    if (msg.role === "client" && !msg.read_at) {
      unreadMap[msg.client_id] = (unreadMap[msg.client_id] ?? 0) + 1;
    }
  }

  const result = clients.map((c) => ({
    ...c,
    email: emailMap[c.id] ?? "",
    last_message: lastMap[c.id] ?? null,
    unread: unreadMap[c.id] ?? 0,
  }));

  return NextResponse.json(result);
}
