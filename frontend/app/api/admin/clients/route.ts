import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

// Returns all registered client-role users for linking to tasks
export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Use empty cookies — service role bypasses RLS entirely, no session needed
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

  // Run both queries in parallel
  const [profilesResult, allUsers] = await Promise.all([
    svc.from("profiles").select("id, full_name, company_name").eq("role", "client").order("full_name"),
    listAllUsers(),
  ]);

  if (profilesResult.error) {
    console.error("[admin/clients] profiles query error:", profilesResult.error);
    return NextResponse.json({ error: profilesResult.error.message }, { status: 500 });
  }

  const clients = profilesResult.data ?? [];
  const emailMap: Record<string, string> = {};
  for (const u of allUsers) {
    emailMap[u.id] = u.email ?? "";
  }

  const response = NextResponse.json(
    clients.map(c => ({
      id: c.id,
      full_name: c.full_name || null,
      company_name: (c as { company_name?: string | null }).company_name || null,
      email: emailMap[c.id] ?? "",
    }))
  );
  response.headers.set("Cache-Control", "private, max-age=30, stale-while-revalidate=60");
  return response;
}
