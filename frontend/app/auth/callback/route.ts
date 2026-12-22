import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { creditReferral } from "@/lib/auth/credit-referral";

// Layer 3 — Allowed post-auth redirect destinations.
// Only allow internal paths to prevent open-redirect attacks.
const ALLOWED_NEXT_PATHS = ["/dashboard", "/developer", "/admin", "/solutions", "/"];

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
