import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

// Layer 3 — Allowed post-auth redirect destinations.
// Only allow internal paths to prevent open-redirect attacks.
const ALLOWED_NEXT_PATHS = ["/dashboard", "/developer", "/admin", "/solutions", "/"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeNext(next: string | null): string {
  if (!next) return "/dashboard";
  if (
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.includes(":") &&
    ALLOWED_NEXT_PATHS.some(p => next === p || next.startsWith(p + "/"))
  ) {
    return next;
  }
  return "/dashboard";
}

/**
 * If the browser carries an `inai_ref` cookie, credit the referrer by
 * inserting a referrals row. Uses the service role so it bypasses RLS on
 * the new user's very first session. No-op if already credited.
 */
async function creditReferral(
  refCode: string,
  newUserId: string,
  newUserEmail: string,
) {
  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  // Resolve referrer_id: match profiles.referral_code, or treat the cookie
  // value as a direct profile UUID (legacy fallback).
  let referrerId: string | null = null;

  const { data: byCode } = await db
    .from("profiles")
    .select("id")
    .eq("referral_code", refCode)
    .maybeSingle();
  if (byCode?.id) referrerId = byCode.id as string;

  if (!referrerId && UUID_RE.test(refCode)) {
    const { data: byId } = await db
      .from("profiles")
      .select("id")
      .eq("id", refCode)
      .maybeSingle();
    if (byId?.id) referrerId = byId.id as string;
  }

  if (!referrerId || referrerId === newUserId) return;

  // Avoid duplicating if this callback fires twice
  const { data: existing } = await db
    .from("referrals")
    .select("id")
    .eq("referrer_id", referrerId)
    .eq("referred_client_id", newUserId)
    .maybeSingle();
  if (existing) return;

  await db.from("referrals").insert({
    referrer_id: referrerId,
    referred_email: newUserEmail,
    referred_client_id: newUserId,
    status: "signed_up",
    reward_granted: false,
  });
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeNext(searchParams.get("next"));

  if (!code) {
    console.warn("[auth/callback] no code param — redirecting to signin error");
    return NextResponse.redirect(`${origin}/auth/signin?error=verification_failed`);
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    },
  );

  const { error, data } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    console.error("[auth/callback] exchangeCodeForSession failed:", error.message);
    return NextResponse.redirect(`${origin}/auth/signin?error=verification_failed`);
  }

  // Referral attribution — non-blocking best effort
  const refCookie = cookieStore.get("inai_ref")?.value;
  if (refCookie && data.user?.id && data.user?.email) {
    try {
      await creditReferral(refCookie, data.user.id, data.user.email);
    } catch (err) {
      console.error("[auth/callback] referral crediting failed:", err);
    }
    cookieStore.set("inai_ref", "", { path: "/", maxAge: 0 });
  }

  // Role-based routing: read role from profiles table (not JWT metadata,
  // which is not populated for email-confirmed sign-ups)
  let role: string | null = null;
  if (data.user?.id) {
    try {
      const svcClient = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!,
        { cookies: { getAll: () => [], setAll: () => {} } },
      );
      const { data: profile, error: profileErr } = await svcClient
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .single();
      if (profileErr) {
        console.error("[auth/callback] profile role lookup failed:", profileErr.message);
      } else {
        role = (profile as { role?: string } | null)?.role ?? null;
      }
    } catch (err) {
      console.error("[auth/callback] profile role lookup threw:", err);
    }
  }

  const destination = role === "developer" ? "/developer" : role === "admin" ? "/admin" : next;
  console.info(`[auth/callback] user=${data.user?.id} role=${role ?? "client"} → ${destination}`);
  return NextResponse.redirect(`${origin}${destination}`);
}
