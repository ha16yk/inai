/**
 * GET /api/admin/track/chat
 *
 * Returns recent chat conversations for the Track page:
 * - support_messages  (client ↔ developer/agent chats)
 * - dev_messages      (developer ↔ admin chats)
 *
 * Admin only.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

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

  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 200);

  const db = svc();

  // Fetch recent support messages and dev messages in parallel
  const [{ data: supportMsgs }, { data: devMsgs }, { data: usersData }] = await Promise.all([
    db.from("support_messages")
      .select("id, client_id, role, content, media_type, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
    db.from("dev_messages")
      .select("id, developer_id, sender_id, sender_role, content, media_type, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(limit),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);

  const emailMap: Record<string, string> = {};
  for (const u of usersData?.users ?? []) emailMap[u.id] = u.email ?? "";

  // Fetch profile names for client_ids and developer_ids
  const allUserIds = [
    ...(supportMsgs ?? []).map(m => m.client_id),
    ...(devMsgs ?? []).map(m => m.developer_id),
  ].filter(Boolean);
  const uniqueIds = [...new Set(allUserIds)];

  const { data: profiles } = uniqueIds.length > 0
    ? await db.from("profiles").select("id, full_name").in("id", uniqueIds)
    : { data: [] };

  const nameMap: Record<string, string> = {};
  for (const p of profiles ?? []) nameMap[p.id] = p.full_name ?? emailMap[p.id] ?? p.id.slice(0, 8);

  return NextResponse.json({
    support: (supportMsgs ?? []).map(m => ({
      ...m,
      client_name: nameMap[m.client_id] ?? emailMap[m.client_id] ?? "Unknown",
      client_email: emailMap[m.client_id] ?? "",
    })),
    dev: (devMsgs ?? []).map(m => ({
      ...m,
      developer_name: nameMap[m.developer_id] ?? emailMap[m.developer_id] ?? "Unknown",
      developer_email: emailMap[m.developer_id] ?? "",
    })),
  });
}
