import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

async function getAuthenticatedUser() {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue for an expired-but-refreshable session.
  const verified = await verifySessionFromCookies(cookieStore.getAll());
  if (verified) return { id: verified.userId };

  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await client.auth.getUser();
  return user;
}

async function svc() {
  const c = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => c.getAll(), setAll: () => {} } },
  );
}

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await svc();
  const { data, error } = await db
    .from("client_tasks")
    .select("id, title, description, status, priority, due_date, created_at, developer_id, profiles!developer_id(full_name)")
    .eq("client_id", user.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Flatten profiles join (Supabase returns FK join as array)
  const tasks = (data ?? []).map(t => ({
    ...t,
    developer_name: Array.isArray(t.profiles)
      ? ((t.profiles[0] as { full_name: string | null } | undefined)?.full_name ?? null)
      : ((t.profiles as { full_name: string | null } | null)?.full_name ?? null),
    profiles: undefined,
  }));

  const response = NextResponse.json(tasks);
  response.headers.set("Cache-Control", "private, max-age=10, stale-while-revalidate=20");
  return response;
}
