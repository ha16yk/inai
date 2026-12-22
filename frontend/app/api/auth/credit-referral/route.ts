import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { creditReferral } from "@/lib/auth/credit-referral";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

/**
 * Password signup never passes through /auth/callback, so the referral cookie
 * was only consumed for OAuth and email-confirm links. This runs once a
 * session exists and then clears the cookie.
 */
export async function POST() {
  const cookieStore = await cookies();
  const refCode = cookieStore.get("inai_ref")?.value;
  if (!refCode) return NextResponse.json({ ok: true });

  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;
  let email = (await verifySessionFromCookies(cookieStore.getAll()))?.email ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ ok: true });
    userId = user.id;
    email = user.email ?? null;
  }

  if (userId && email) {
    try {
      await creditReferral(refCode, userId, email);
    } catch (err) {
      console.error("[auth/credit-referral] failed:", err);
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set("inai_ref", "", { path: "/", maxAge: 0 });
  return response;
}
