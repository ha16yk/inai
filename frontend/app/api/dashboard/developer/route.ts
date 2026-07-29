/**
 * GET /api/dashboard/developer
 * Returns the assigned developer for the currently logged-in client.
 * Uses service role so it bypasses profile RLS (clients can't read other profiles directly).
 */

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

export async function GET() {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to the anon client for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const userClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  // Use service role to bypass RLS and read the developer's profile
  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data: profile, error: profileErr } = await svc
    .from("profiles")
    .select("assigned_developer_id, developer:profiles!assigned_developer_id(id, full_name)")
    .eq("id", user.id)
    .single();
  if (profileErr) return NextResponse.json({ error: profileErr.message }, { status: 500 });

  if (!profile?.assigned_developer_id) return NextResponse.json(null);
  return NextResponse.json((profile as unknown as { developer: unknown }).developer ?? null);
}
