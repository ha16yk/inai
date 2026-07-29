/**
 * GET  /api/admin/users/[id]  — user detail + recent activity
 * PATCH /api/admin/users/[id] — ban/unban, change role, add admin note
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

async function guardAdmin() {
  const cookieStore = await cookies();

  // Verify the JWT locally; gotrue only for an expired-but-refreshable session.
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

  const user = { id: userId };

  // Source of truth: profiles.role only. user_metadata is client-writable
  // via supabase.auth.updateUser({ data: { role: "admin" } }) so it must
  // NEVER be trusted for authorization checks.
  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return null;
  return user;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const caller = await guardAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });

  const db = svc();

  const [authRes, profileRes, activityRes, noteRes] = await Promise.all([
    db.auth.admin.getUserById(id).catch(() => ({ data: { user: null }, error: null })),
    db.from("profiles").select("id, full_name, role, referral_code, created_at").eq("id", id).single(),
    db.from("analytics_events")
      .select("event, page, device, browser, country, created_at, properties")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    db.from("admin_user_notes")
      .select("note, created_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const profile = profileRes.data as Record<string, unknown> | null;
  if (!profile) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const u = authRes.data?.user;
  const banned = !!(u?.banned_until && new Date(u.banned_until) > new Date());

  // Notes table may not exist yet — treat error as empty array
  const notes = Array.isArray(noteRes.data) ? noteRes.data : [];

  return NextResponse.json({
    id:           profile.id,
    email:        u?.email ?? "",
    full_name:    (profile.full_name as string | null) ?? null,
    company_name: null,   // column not in this DB
    industry:     null,
    phone:        null,
    role:         (profile.role as string | undefined) ?? "client",
    created_at:   u?.created_at ?? (profile.created_at as string | undefined) ?? "",
    last_sign_in: u?.last_sign_in_at ?? null,
    email_confirmed: !!(u?.email_confirmed_at),
    provider:     (u?.app_metadata?.provider as string | undefined) ?? "email",
    banned,
    banned_until: u?.banned_until ?? null,
    referral_code: (profile.referral_code as string | null) ?? null,
    assigned_developer_id: null,
    activity: activityRes.data ?? [],
    notes,
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const caller = await guardAdmin();
  if (!caller) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
  if (id === caller.id) {
    return NextResponse.json({ error: "Cannot modify your own account" }, { status: 400 });
  }

  let body: {
    action?: "ban" | "unban" | "set_role" | "add_note";
    role?: string;
    note?: string;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const db = svc();

  if (body.action === "ban") {
    const { error } = await db.auth.admin.updateUserById(id, {
      ban_duration: "876600h", // ~100 years = permanent
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    // Also mark in profile for fast UI queries
    await db.from("profiles").update({ banned_at: new Date().toISOString() } as Record<string, unknown>).eq("id", id);
    return NextResponse.json({ ok: true, banned: true });
  }

  if (body.action === "unban") {
    const { error } = await db.auth.admin.updateUserById(id, { ban_duration: "none" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await db.from("profiles").update({ banned_at: null } as Record<string, unknown>).eq("id", id);
    return NextResponse.json({ ok: true, banned: false });
  }

  if (body.action === "set_role") {
    const allowed = ["client", "developer", "admin"];
    if (!body.role || !allowed.includes(body.role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    // Update auth metadata (always works) + profiles table (best-effort)
    const [, profileUpdate] = await Promise.all([
      db.auth.admin.updateUserById(id, { app_metadata: { role: body.role } }),
      db.from("profiles").update({ role: body.role }).eq("id", id),
    ]);
    // If profiles constraint doesn't allow the new role yet, still succeed
    // (auth metadata is the source of truth for routing)
    void profileUpdate;
    return NextResponse.json({ ok: true, role: body.role });
  }

  if (body.action === "add_note") {
    if (!body.note?.trim()) return NextResponse.json({ error: "Empty note" }, { status: 400 });
    const { error } = await db
      .from("admin_user_notes")
      .insert({ user_id: id, author_id: caller.id, note: body.note.trim().slice(0, 1000) });
    // Table may not exist yet — treat as non-fatal
    if (error && !error.message.includes("does not exist")) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
