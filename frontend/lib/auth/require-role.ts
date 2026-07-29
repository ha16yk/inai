import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

/**
 * Server-side role guards for PAGES (as opposed to API routes, which use
 * require-admin.ts / require-developer.ts and return a Response).
 *
 * The admin, developer and dashboard layouts previously contained no auth logic
 * at all — every page under them was a client component, so middleware was the
 * single thing standing between an anonymous visitor and the admin shell. When
 * a matcher bug made middleware skippable, nothing else objected.
 *
 * The API routes underneath are individually guarded, so this protects the UI
 * surface rather than the data; that is still worth having, and it means a
 * future middleware regression cannot silently expose the console.
 */

export type Role = "admin" | "developer" | "client";

async function currentRole(): Promise<{ userId: string; role: Role | null } | null> {
  const cookieStore = await cookies();

  // Cryptographic local verification — a forged cookie fails the HMAC check
  // exactly as it failed getUser(), without gotrue's ~100ms round-trip. The
  // network path remains as fallback so an expired-but-refreshable session
  // (already refreshed by middleware in the same request) still resolves.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    userId = user.id;
  }

  // Role comes from the profiles table, never from user_metadata — that is
  // client-writable via auth.updateUser().
  const service = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
  const { data: profile } = await service
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  return { userId, role: (profile?.role as Role) ?? null };
}

/**
 * Redirect targets mirror middleware.ts exactly. If they diverge, a user whose
 * role fails both checks bounces between them forever.
 */
export async function requireAdminPage(): Promise<string> {
  const who = await currentRole();
  if (!who) redirect("/");
  if (who.role !== "admin") redirect(who.role === "developer" ? "/developer" : "/dashboard");
  return who.userId;
}

export async function requireDeveloperPage(): Promise<string> {
  const who = await currentRole();
  if (!who) redirect("/auth/signin");
  if (who.role === "admin") redirect("/admin");
  if (who.role !== "developer") redirect("/dashboard");
  return who.userId;
}

export async function requireClientPage(): Promise<string> {
  const who = await currentRole();
  if (!who) redirect("/auth/signin");
  if (who.role === "admin") redirect("/admin");
  if (who.role === "developer") redirect("/developer");
  // No profile row means the account was deleted (ON DELETE CASCADE) — a
  // locally verified token cannot see that, so a null role must never fall
  // through as "an ordinary client". Middleware clears the cookie; this is
  // the backstop if it was ever bypassed. "/" and not the signin page: the
  // session still looks valid, and signin would bounce straight back here.
  if (who.role === null) redirect("/");
  return who.userId;
}
