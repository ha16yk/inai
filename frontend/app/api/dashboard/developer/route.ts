/**
 * GET /api/dashboard/developer
 * Returns the assigned developer for the currently logged-in client.
 * Uses service role so it bypasses profile RLS (clients can't read other profiles directly).
 */

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export async function GET() {
  const cookieStore = await cookies();

  // Verify the user is authenticated via anon client
  const userClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Use service role to bypass RLS and read the developer's profile
  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data: profile } = await svc
    .from("profiles")
    .select("assigned_developer_id")
    .eq("id", user.id)
    .single();

  if (!profile?.assigned_developer_id) {
    return NextResponse.json(null);
  }

  const { data: dev } = await svc
    .from("profiles")
    .select("id, full_name")
    .eq("id", profile.assigned_developer_id)
    .single();

  return NextResponse.json(dev ?? null);
}
