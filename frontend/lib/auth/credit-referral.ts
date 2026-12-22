import { createServerClient } from "@supabase/ssr";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Credit the referrer named by an `inai_ref` cookie. No-op if the code does
 * not match a profile, the visitor referred themselves, or the row exists.
 */
export async function creditReferral(
  refCode: string,
  newUserId: string,
  newUserEmail: string,
) {
  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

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
