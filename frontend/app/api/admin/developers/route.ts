import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  async function listAllUsers() {
    const users: Array<{ id: string; email?: string }> = [];
    let page = 1;
    while (true) {
      const { data, error } = await svc.auth.admin.listUsers({ perPage: 1000, page });
      // Inside a helper that returns an array — surface the failure to the
      // handler rather than smuggling a Response out of it.
      if (error) throw new Error(`listUsers failed: ${error.message}`);
      const batch = data?.users ?? [];
      users.push(...batch);
      if (batch.length < 1000) break;
      page++;
    }
    return users;
  }

  // Run all three queries in parallel
  const [{ data: devs }, allUsers, { data: counts }] = await Promise.all([
    svc.from("profiles").select("id, full_name").eq("role", "developer").order("full_name"),
    listAllUsers(),
    svc.from("profiles").select("assigned_developer_id").not("assigned_developer_id", "is", null),
  ]);

  if (!devs?.length) return NextResponse.json([]);

  const emailMap: Record<string, string> = {};
  for (const u of allUsers) {
    emailMap[u.id] = u.email ?? "";
  }

  const countMap: Record<string, number> = {};
  for (const row of counts ?? []) {
    if (row.assigned_developer_id) {
      countMap[row.assigned_developer_id] = (countMap[row.assigned_developer_id] ?? 0) + 1;
    }
  }

  const response = NextResponse.json(devs.map(d => ({
    ...d,
    email: emailMap[d.id] ?? "",
    assigned_count: countMap[d.id] ?? 0,
  })));
  response.headers.set("Cache-Control", "private, max-age=60, stale-while-revalidate=120");
  return response;
}
