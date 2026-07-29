import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  const cookieStore = await cookies();

  // Local JWT verification, with gotrue kept only for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const { data, error } = await svc()
    .from("invoices")
    .select("id, solution_name, period_start, period_end, due_date, total_amd, status, pdf_url, payment_proof_url, assignment_id, created_at")
    .eq("client_id", userId)
    .neq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}
