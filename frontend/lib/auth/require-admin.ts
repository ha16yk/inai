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

export type AdminGuardSuccess = { userId: string };

export async function requireAdmin(): Promise<AdminGuardSuccess | NextResponse> {
  const cookieStore = await cookies();

  // Use the anon key — the user's session JWT is in cookies and gets verified by Supabase.
  // getUser() does a server-side token verification, not just a local decode.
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

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return { userId: user.id };
}
