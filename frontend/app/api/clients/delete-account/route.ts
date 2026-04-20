/**
 * DELETE /api/clients/delete-account
 * Permanently deletes the authenticated user's account and profile.
 *
 * Requires a confirmation body: { "confirm": "DELETE" }
 * Rate-limited to 3 attempts per hour per user.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Rate limit: 3 delete attempts per hour per user
const _deleteRateStore = new Map<string, { count: number; resetAt: number }>();
function isDeleteRateLimited(userId: string): boolean {
  const now = Date.now();
  const rec = _deleteRateStore.get(userId);
  if (!rec || now > rec.resetAt) {
    _deleteRateStore.set(userId, { count: 1, resetAt: now + 3_600_000 });
    return false;
  }
  if (rec.count >= 3) return true;
  rec.count += 1;
  return false;
}

export async function DELETE(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });

  if (isDeleteRateLimited(user.id)) {
    return NextResponse.json({ detail: "Too many attempts" }, { status: 429 });
  }

  // Require explicit confirmation body
  let body: { confirm?: unknown };
  try {
    body = await req.json() as { confirm?: unknown };
  } catch {
    return NextResponse.json({ detail: "Request body required" }, { status: 400 });
  }

  if (body.confirm !== "DELETE") {
    return NextResponse.json(
      { detail: 'Send { "confirm": "DELETE" } to permanently delete your account' },
      { status: 400 },
    );
  }

  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { error } = await svc.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ detail: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
