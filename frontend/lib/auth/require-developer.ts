import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const _roleCache = new Map<string, { isDev: boolean; expiresAt: number }>();

export async function requireDeveloper(): Promise<{ userId: string } | NextResponse> {
  const cookieStore = await cookies();

  // Local JWT verification first; gotrue only as the fallback for an
  // expired-but-refreshable session. Same rationale as require-admin.ts.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const anon = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await anon.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  const cached = _roleCache.get(user.id);
  if (cached && Date.now() < cached.expiresAt) {
    if (!cached.isDev) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return { userId: user.id };
  }

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data: profile } = await svc
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const isDev = profile?.role === "developer" || profile?.role === "admin";
  _roleCache.set(user.id, { isDev, expiresAt: Date.now() + 60_000 });

  if (!isDev) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return { userId: user.id };
}
