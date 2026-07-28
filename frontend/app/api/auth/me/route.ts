import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

const _cache = new Map<string, { role: string | null; expiresAt: number }>();

export async function GET() {
  const cookieStore = await cookies();

  // Verify the session with the anon client
  const anonClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  const { data: { user } } = await anonClient.auth.getUser();
  if (!user) return NextResponse.json({ role: null });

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
