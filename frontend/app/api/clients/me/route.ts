/**
 * GET  /api/clients/me  — fetch own profile
 * PATCH /api/clients/me — upsert own profile (creates row if missing)
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

async function getClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

// Service role client — bypasses RLS, needed for upsert when profile row is missing
function getSvcClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET() {
  // Verify the JWT locally; gotrue only for an expired-but-refreshable session.
  const cookieStore = await cookies();
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = await getClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  // Read with service role so RLS never blocks it
  const svc = getSvcClient();
  const { data, error } = await svc
    .from("profiles")
    .select("id, full_name, company_name, industry, phone, role")
    .eq("id", user.id)
    .single();

  if (error && error.code !== "PGRST116") {
    return NextResponse.json({ detail: error.message }, { status: 500 });
  }

  const row = (data ?? {}) as Record<string, unknown>;
  return NextResponse.json({
    id:           row.id           ?? user.id,
    full_name:    row.full_name    ?? null,
    company_name: row.company_name ?? null,
    industry:     row.industry     ?? null,
    phone:        row.phone        ?? null,
    role:         row.role         ?? "client",
  });
}

export async function PATCH(req: NextRequest) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ detail: "Payload too large" }, { status: 413 });
  }

  const cookieStore = await cookies();
  const verified = await verifySessionFromCookies(cookieStore.getAll());
  let userId = verified?.userId ?? null;
  let email = verified?.email ?? null;

  if (!userId) {
    const supabase = await getClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
    userId = user.id;
    email = user.email ?? null;
  }

  const user = { id: userId, email };

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ detail: "Invalid JSON" }, { status: 400 });
  }

  // Build the update payload — only include non-empty strings, null clears the field
  const allowed = ["full_name", "company_name", "industry", "phone"] as const;
  const updates: Record<string, string | null> = {};
  for (const field of allowed) {
    if (field in body) {
      const v = body[field];
      updates[field] = typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null;
    }
  }

  // full_name must never be null (NOT NULL column) — use email prefix as fallback
  if (!updates.full_name) {
    updates.full_name = user.email?.split("@")[0] ?? "User";
  }

  // Use UPSERT so it creates the profile row if it doesn't exist yet,
  // and updates it if it does. Service role bypasses RLS for INSERT case.
  const svc = getSvcClient();

  // First, try with all columns (works after migration 022)
  const { error } = await svc
    .from("profiles")
    .upsert(
      { id: user.id, role: "client", ...updates },
      { onConflict: "id" },
    );

  if (error) {
    // If optional columns don't exist yet, retry with only full_name
    if (error.message.includes("column") || error.message.includes("schema cache")) {
      const { error: retryError } = await svc
        .from("profiles")
        .upsert(
          { id: user.id, role: "client", full_name: updates.full_name },
          { onConflict: "id" },
        );
      if (retryError) return NextResponse.json({ detail: retryError.message }, { status: 500 });
      // Saved partially — only full_name. Tell client to run migration.
      return NextResponse.json({ ok: true, partial: true });
    }
    return NextResponse.json({ detail: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
