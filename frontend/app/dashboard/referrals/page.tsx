"use client";
import { createClient } from "@/lib/supabase/client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";

interface Referral {
  id: string;
  referred_email: string;
  status: string;
  reward_amd: number | null;
  created_at: string;
}

export default function ReferralsPage() {
  const t = useT();
  const { user } = useAuth();
  const STATUS_LABEL: Record<string, string> = {
    pending:   t("dashboard.referrals.statuses.pending"),
    converted: t("dashboard.referrals.statuses.converted"),
    rewarded:  t("dashboard.referrals.statuses.rewarded"),
  };
  const [referrals,    setReferrals]    = useState<Referral[]>([]);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [loadingCode,  setLoadingCode]  = useState(true);
  const [copied,       setCopied]       = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://inai.am";
  const referralLink = referralCode ? `${origin}/ref/${referralCode}` : "";

  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    // Fetch referral_code from profile (not the user UUID)
    supabase
      .from("profiles")
      .select("referral_code")
      .eq("id", user.id)
      .single()
      .then(({ data }) => { setReferralCode(data?.referral_code ?? user.id); setLoadingCode(false); }, () => { setReferralCode(user.id); setLoadingCode(false); });

    supabase
      .from("referrals")
      .select("id, referred_email, status, reward_amd, created_at")
      .eq("referrer_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => setReferrals((data as Referral[]) ?? []));
  }, [user]);

  function copyLink() {
    void navigator.clipboard.writeText(referralLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const totalReward = referrals.reduce((s, r) => s + (r.reward_amd ?? 0), 0);

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto">
      <div className="pt-4 pb-8 md:pb-12 flex flex-col gap-2">
        <BracketLabel variant="cyan">{t("dashboard.referrals.badge")}</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight">
          {t("dashboard.referrals.heading")}
        </h1>
        <p className="font-body text-sm text-text-secondary max-w-md">
          {t("dashboard.referrals.subtitle")}
        </p>
      </div>

      {/* Referral link */}
      <div className="flex flex-col gap-4 p-4 md:p-6 bg-bg-card border border-bg-border mb-8 md:mb-10">
        <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("dashboard.referrals.yourLink")}</span>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <span className="flex-1 font-mono text-xs text-text-secondary truncate border border-bg-border px-3 py-2 min-h-[44px] flex items-center bg-bg-base min-w-0">
            {loadingCode ? <span className="animate-pulse text-text-muted">{t("dashboard.referrals.loadingLink")}</span> : referralLink}
          </span>
          <Button variant="filled" size="sm" onClick={copyLink} disabled={loadingCode || !referralLink} className="shrink-0">
            {copied ? t("dashboard.referrals.copied") : t("dashboard.referrals.copy")}
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 mb-8 md:mb-10">
        <div className="p-4 bg-bg-card border border-bg-border flex flex-col gap-1">
          <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("dashboard.referrals.totalReferrals")}</span>
          <span className="font-mono text-2xl md:text-3xl font-black text-text-primary">{referrals.length}</span>
        </div>
        <div className="p-4 bg-bg-card border border-bg-border flex flex-col gap-1">
          <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("dashboard.referrals.totalEarned")}</span>
          <span className="font-mono text-2xl md:text-3xl font-black text-cyan-primary">{totalReward.toLocaleString()} AMD</span>
        </div>
      </div>

      {/* Referral list */}
      {referrals.length > 0 && (
        <div className="flex flex-col gap-3">
          <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("dashboard.referrals.history")}</span>
          {referrals.map((r) => (
            <div key={r.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3 bg-bg-card border border-bg-border">
              <span className="font-body text-sm text-text-secondary break-all">{r.referred_email}</span>
              <div className="flex items-center gap-4 shrink-0">
                {r.reward_amd && (
                  <span className="font-mono text-xs text-cyan-primary">+{r.reward_amd.toLocaleString()} AMD</span>
                )}
                <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">{STATUS_LABEL[r.status] ?? r.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
