/**
 * GET /api/admin/users
 *
 * Returns all users. Uses profiles table as the primary source (always has
 * everyone), then enriches with auth data (last_sign_in, email, ban status).
 * Admin only.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

export async function GET() {
  // ── Auth check ──────────────────────────────────────────────────────────────
  const cookieStore = await cookies();

  // Verify the JWT locally and only fall back to gotrue for an
  // expired-but-refreshable session.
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

  const user = { id: userId };

  // Check role from profiles table (most reliable — app_metadata may lag)
  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data: callerProfile, error: callerProfileErr } = await svc
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .single();
  if (callerProfileErr) return NextResponse.json({ error: callerProfileErr.message }, { status: 500 });

  // Source of truth: profiles.role only. user_metadata is client-writable
  // (supabase.auth.updateUser({ data: { role: "admin" } })) so it must NEVER
  // be trusted for authorization. app_metadata is server-only but lags
  // profile changes; profiles.role is the consistent source.
  if (callerProfile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // ── Primary source: profiles table ──────────────────────────────────────────
  // Specific columns only — response shape uses id, full_name, phone, role, referral_code, created_at
  const { data: profiles, error: profilesError } = await svc
    .from("profiles")
    .select("id, full_name, phone, role, referral_code, created_at")
    .order("role")
    .order("full_name");

  if (profilesError) {
    return NextResponse.json({ error: profilesError.message }, { status: 500 });
  }

  const allProfiles = profiles ?? [];
  if (allProfiles.length === 0) return NextResponse.json([]);

  // ── Enrich: auth data per user (batch via listUsers) ────────────────────────
  type AuthUser = {
    id: string;
    email?: string;
    last_sign_in_at?: string;
    created_at: string;
    email_confirmed_at?: string;
    banned_until?: string;
    app_metadata?: Record<string, unknown>;
  };

  const authMap: Record<string, AuthUser> = {};
  try {
    const { data: authData, error: authDataErr } = await svc.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (authDataErr) return NextResponse.json({ error: authDataErr.message }, { status: 500 });
    for (const u of (authData?.users ?? [])) {
      authMap[u.id] = u as AuthUser;
    }
  } catch {
    // auth.admin may not be available in all environments — degrade gracefully
  }

  // ── Analytics: sessions (last 90 days) + last seen ──────────────────────────
  const since90 = new Date(Date.now() - 90 * 86400_000).toISOString();
  const profileIds = allProfiles.map((p) => p.id);

  const [sessionRes, lastSeenRes] = await Promise.all([
    svc
      .from("analytics_events")
      .select("user_id, session_id")
      .in("user_id", profileIds)
      .gte("created_at", since90)
      .limit(50000),
    svc
      .from("analytics_events")
      .select("user_id, created_at, page")
      .in("user_id", profileIds)
      .order("created_at", { ascending: false })
      .limit(5000),
  ]);

  const sessionMap: Record<string, number> = {};
  for (const row of (sessionRes.data ?? [])) {
    if (row.user_id) sessionMap[row.user_id] = (sessionMap[row.user_id] ?? 0) + 1;
  }

  const lastSeenMap: Record<string, { at: string; page: string }> = {};
  for (const row of (lastSeenRes.data ?? [])) {
    if (row.user_id && !lastSeenMap[row.user_id]) {
      lastSeenMap[row.user_id] = { at: row.created_at, page: row.page };
    }
  }

  // ── Build response ───────────────────────────────────────────────────────────
  type ProfileRow = { id: string; role?: string; full_name?: string; phone?: string | null; referral_code?: string; [k: string]: unknown };
  const users = (allProfiles as ProfileRow[]).map((p) => {
    const auth = authMap[p.id];
    const banned = !!(auth?.banned_until && new Date(auth.banned_until) > new Date());
    return {
      id:              p.id,
      email:           auth?.email ?? "",
      full_name:       p.full_name ?? null,
      phone:           (p.phone as string | null) ?? null,
      role:            p.role ?? "client",
      created_at:      auth?.created_at ?? (p.created_at as string | undefined) ?? "",
      last_sign_in:    auth?.last_sign_in_at ?? null,
      last_seen:       lastSeenMap[p.id] ?? null,
      sessions_90d:    sessionMap[p.id] ?? 0,
      banned,
      email_confirmed: !!(auth?.email_confirmed_at),
      provider:        (auth?.app_metadata?.provider as string | undefined) ?? "email",
    };
  });

  // Sort: admins first, then developers, then clients; within group by last_sign_in desc
  const roleOrder: Record<string, number> = { admin: 0, developer: 1, client: 2 };
  users.sort((a, b) => {
    const ro = (roleOrder[a.role] ?? 3) - (roleOrder[b.role] ?? 3);
    if (ro !== 0) return ro;
    return (b.last_sign_in ?? "").localeCompare(a.last_sign_in ?? "");
  });

  return NextResponse.json(users);
}

/**
 * POST /api/admin/users
 * Create a new user (invite) with email, name, and role.
 * Admin only.
 */
export async function POST(req: NextRequest) {
  const cookieStore = await cookies();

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

  const user = { id: userId };

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
  const { data: callerProfile, error: callerProfileErr } = await svc.from("profiles").select("role").eq("id", user.id).single();
  if (callerProfileErr) return NextResponse.json({ error: callerProfileErr.message }, { status: 500 });
  if (callerProfile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: { email?: string; full_name?: string; role?: string; password?: string };
  try { body = await req.json() as typeof body; }
  catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  const email     = typeof body.email     === "string" ? body.email.trim().toLowerCase()   : "";
  const full_name = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 200) : "";
  const role      = ["client", "developer", "admin"].includes(body.role ?? "") ? body.role! : "client";
  const password  = typeof body.password  === "string" && body.password.length >= 8 ? body.password : null;

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
  }

  const createOpts = password
    ? { email, password, app_metadata: { role }, user_metadata: { full_name } }
    : { email, email_confirm: true, app_metadata: { role }, user_metadata: { full_name } };

  const { data: newUser, error: createErr } = await svc.auth.admin.createUser(createOpts);
  if (createErr) {
    if (createErr.message.includes("already")) {
      return NextResponse.json({ error: "A user with this email already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: createErr.message }, { status: 500 });
  }

  // Upsert profile row (full_name column is NOT NULL with default '')
  await svc.from("profiles").upsert({
    id: newUser.user.id,
    full_name: full_name || "",
    role,
  });

  return NextResponse.json({
    id:        newUser.user.id,
    email:     newUser.user.email,
    full_name: full_name || "",
    role,
    created_at: newUser.user.created_at,
  }, { status: 201 });
}
