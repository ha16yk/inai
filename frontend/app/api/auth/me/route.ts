import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const _cache = new Map<string, { role: string | null; expiresAt: number }>();

export async function GET() {
  const cookieStore = await cookies();

  // This route runs on every page load, so it verifies the JWT locally and
  // only falls back to gotrue for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const anonClient = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await anonClient.auth.getUser();
    if (!user) return NextResponse.json({ role: null });
    userId = user.id;
  }

  const user = { id: userId };

  const cached = _cache.get(user.id);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json({ role: cached.role });
  }

  // Use service role to bypass RLS when reading the profile
  const serviceClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data: profile, error: profileErr } = await serviceClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profileErr) return NextResponse.json({ error: profileErr.message }, { status: 500 });

  const role = profile?.role ?? null;
  _cache.set(user.id, { role, expiresAt: Date.now() + 60_000 });
  return NextResponse.json({ role });
}
