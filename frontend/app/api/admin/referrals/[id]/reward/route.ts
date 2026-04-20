/**
 * POST /api/admin/referrals/[id]/reward
 *
 * Marks a referral as rewarded and sends a thank-you email to the referrer.
 * Admin only.
 */

import { NextRequest, NextResponse } from "next/server";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function buildReferralRewardEmail(name: string): string {
  const first = esc(name.split(" ")[0] ?? "there");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#0a0a12;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" border="0">
  <tr><td align="center" style="padding:40px 16px">
    <table width="560" cellpadding="0" cellspacing="0" border="0"
           style="background:#10101e;border:1px solid #1f2937;border-radius:4px">
      <tr><td style="padding:24px 32px;border-bottom:1px solid #1f2937">
        <span style="font-family:monospace;font-size:18px;font-weight:900;letter-spacing:0.2em;color:#00d4d0">INAI</span>
      </td></tr>
      <tr><td style="padding:32px">
        <h1 style="margin:0 0 8px;font-size:22px;font-weight:900;color:#e2e8f0">Your reward has been approved!</h1>
        <p style="margin:16px 0;font-size:14px;line-height:1.6;color:#9ca3af">Hi <span style="color:#00d4d0;font-weight:600">${first}</span>,</p>
        <p style="margin:16px 0;font-size:14px;line-height:1.6;color:#9ca3af">Your referral has successfully converted to a paying client — congratulations! Your reward has been approved.</p>
        <p style="margin:16px 0;font-size:14px;line-height:1.6;color:#9ca3af">Our team will reach out within <strong style="color:#e2e8f0">2 business days</strong> to arrange the reward.</p>
        <p style="margin:16px 0;font-size:14px;line-height:1.6;color:#9ca3af">Thank you for spreading the word about InAi!</p>
      </td></tr>
      <tr><td style="padding:20px 32px;border-top:1px solid #1f2937">
        <p style="margin:0;font-size:11px;color:#4b5563;font-family:monospace">© InAi · <a href="https://inai.am" style="color:#00d4d0;text-decoration:none">inai.am</a></p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/auth/require-admin";

async function svc() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid referral ID" }, { status: 400 });
  }
  const supabase = await svc();

  // Fetch the referral + referrer profile
  const { data: referral, error } = await supabase
    .from("referrals")
    .select("*, profiles!referrer_id(full_name)")
    .eq("id", id)
    .single();

  if (error || !referral) {
    return NextResponse.json({ error: "Referral not found" }, { status: 404 });
  }
  if (referral.reward_granted) {
    return NextResponse.json({ error: "Reward already granted" }, { status: 409 });
  }
  if (referral.status !== "converted") {
    return NextResponse.json(
      { error: "Referral must be in converted status to grant reward" },
      { status: 400 },
    );
  }

  // Mark as rewarded
  await supabase
    .from("referrals")
    .update({ reward_granted: true, status: "rewarded" })
    .eq("id", id);

  // Fetch referrer email from auth
  const { data: authUser } = await supabase.auth.admin.getUserById(referral.referrer_id);
  const referrerEmail = authUser?.user?.email;
  const referrerName = referral.profiles?.full_name ?? "there";

  // Send reward notification email via Resend directly
  if (referrerEmail) {
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL ?? "InAi <hello@inai.am>",
          to: [referrerEmail],
          subject: "Your InAi referral reward is on its way!",
          html: buildReferralRewardEmail(referrerName),
        }),
      }).catch(() => {});
    }
  }

  return NextResponse.json({ ok: true, referral_id: id });
}
