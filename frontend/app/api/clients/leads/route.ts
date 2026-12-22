import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

const VALID_STATUSES = ["new", "contacted", "qualified", "converted", "rejected"] as const;

async function adminSupabase() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

// Layer 4 — Admin authentication required to view leads
export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const q = searchParams.get("q");

  // Layer 6 — Validate status against known enum values
  const safeStatus =
    status && status !== "all" && (VALID_STATUSES as readonly string[]).includes(status)
      ? status
      : null;

  const supabase = await adminSupabase();
  let query = supabase
    .from("leads")
    .select("id, name, email, company, phone, status, qualification_score, source, follow_up_count, created_at, message")
    .order("created_at", { ascending: false })
    .limit(200);

  if (safeStatus) query = query.eq("status", safeStatus);
  if (q) {
    // Layer 9 — Sanitize search: limit length, strip control characters
    const safeQ = q.replace(/[%_\\]/g, "\\$&").trim().slice(0, 100);
    query = query.ilike("name", `%${safeQ}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}
