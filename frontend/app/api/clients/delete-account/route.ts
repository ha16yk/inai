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
import { ratelimit } from "@/lib/rate-limit";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

export async function DELETE(req: NextRequest) {
  const cookieStore = await cookies();

  // Verify the JWT locally; gotrue only for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  if (!(await ratelimit("delete-account", user.id, { limit: 3, windowSec: 3600 }))) {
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
