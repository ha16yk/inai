/**
 * Security Layer 3 — Admin auth guard for Next.js API routes.
 *
 * Verifies the caller:
 *   1. Has a valid Supabase session (JWT cookie)
 *   2. Has role = "admin" in the profiles table (DB source-of-truth, not just JWT metadata)
 *
 * Usage:
 *   const result = await requireAdmin();
 *   if (result instanceof NextResponse) return result;  // 401 or 403
 *   const { userId } = result;
 */

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

export type AdminGuardSuccess = { userId: string };

// In-memory role cache: avoids a DB round-trip on every admin API call.
// TTL 60s — role changes take effect within a minute.
const _roleCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();

export async function requireAdmin(): Promise<AdminGuardSuccess | NextResponse> {
  const cookieStore = await cookies();

  // Fast path: verify the JWT signature locally (~100ms saved per call —
  // gotrue's GET /user was being paid on every admin API hit, on top of the
  // middleware's own check). Falls back to the server-side getUser() when
  // local verification says no, so an expired-but-refreshable session still
  // resolves. The role NEVER comes from the token either way.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: () => {},
        },
      },
    );
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    userId = data.user.id;
  }

  const user = { id: userId };

  // Serve from cache to avoid a second DB round-trip on every request.
  const cached = _roleCache.get(user.id);
  if (cached && Date.now() < cached.expiresAt) {
    if (!cached.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return { userId: user.id };
  }

  // Always check role from the DB using the service role key so RLS never silently
  // blocks the query. The user identity is already verified above via getUser().
  const serviceClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data: profile } = await serviceClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const isAdmin = profile?.role === "admin";
  _roleCache.set(user.id, { isAdmin, expiresAt: Date.now() + 60_000 });

  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return { userId: user.id };
}
