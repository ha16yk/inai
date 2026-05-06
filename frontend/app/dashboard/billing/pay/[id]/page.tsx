"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";

interface Invoice {
  id: string;
  period_start: string;
  period_end: string;
  total_amd: number;
  status: string;
}

type Tab = "bank";

// Bank details — update to your real account info
const BANK = {
  bank:    "Ameriabank",
  name:    "InAi LLC",
  account: "1570013265600100",
  iban:    "AM17 2280 0000 0015 7001 3265 6001 00",
  swift:   "ARMIAM22",
};

export default function PayInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const router  = useRouter();
  const { user } = useAuth();
  const t = useT();

  const [invoice,  setInvoice]  = useState<Invoice | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab,      setTab]      = useState<Tab>("bank");
  const [copied,   setCopied]   = useState<string | null>(null);
  const [file,     setFile]     = useState<File | null>(null);
  const [uploading,setUploading]= useState(false);
  const [done,     setDone]     = useState(false);
  const [error,    setError]    = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/billing/invoices/${id}`)
      .then(async r => {
        if (r.status === 404 || r.status === 401) { setNotFound(true); setLoading(false); return; }
        if (!r.ok) { setNotFound(true); setLoading(false); return; }
        const data = await r.json() as Invoice;
        setInvoice(data);
        setLoading(false);
      })
      .catch(() => { setNotFound(true); setLoading(false); });
  }, [id]);

  function copy(text: string, key: string) {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    });
  }

  async function submitProof() {
    if (!file || !user || !id) return;
    setError("");
    setUploading(true);

    try {
      const supabase = createClient();
      const ext  = file.name.split(".").pop() ?? "jpg";
      const path = `proofs/${user.id}/${id}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("payment-proofs")
        .upload(path, file, { upsert: true });

      if (uploadErr) {
        setError(t("dashboard.payPage.uploadFailed"));
        setUploading(false);
        return;
      }

      const { data: { publicUrl } } = supabase.storage
        .from("payment-proofs")
        .getPublicUrl(path);

      const res = await fetch(`/api/billing/invoices/${id}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proof_url: publicUrl }),
      });

      if (res.ok) {
        setDone(true);
      } else {
        const d = await res.json() as { detail?: string };
        setError(d.detail ?? t("dashboard.payPage.submissionFailed"));
      }
    } catch {
      setError(t("dashboard.payPage.networkError"));
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return (
      <div className="p-4 md:p-8 max-w-2xl mx-auto">
        <div className="h-64 bg-bg-card border border-bg-border animate-pulse mt-12" />
      </div>
    );
  }

  if (notFound || !invoice) {
    return (
      <div className="p-4 md:p-8 max-w-2xl mx-auto flex flex-col gap-4 pt-16">
        <p className="font-mono text-sm text-text-muted">{t("dashboard.payPage.notFound")}</p>
        <Link href="/dashboard/billing" className="font-mono text-[10px] text-cyan-primary tracking-widest uppercase hover:underline">
          {t("dashboard.payPage.backToInvoices")}
        </Link>
      </div>
    );
  }

  const period = new Date(invoice.period_start).toLocaleDateString("en", { month: "long", year: "numeric" });
  const amount = invoice.total_amd.toLocaleString();

  if (done) {
    return (
      <div className="p-4 md:p-8 max-w-2xl mx-auto flex flex-col items-center gap-6 pt-16 md:pt-24">
        <div className="size-16 rounded-full bg-cyan-primary/10 border border-cyan-primary flex items-center justify-center">
          <span className="text-cyan-primary text-2xl">✓</span>
        </div>
        <BracketLabel variant="cyan">{t("dashboard.payPage.proofSubmitted")}</BracketLabel>
        <h1 className="font-display text-xl md:text-2xl font-black text-text-primary text-center">
          {t("dashboard.payPage.confirmTitle")}
        </h1>
        <p className="font-body text-sm text-text-secondary text-center max-w-sm">
          {t("dashboard.payPage.confirmBody")}
        </p>
        <Link href="/dashboard/billing" className="font-mono text-[10px] text-cyan-primary tracking-widest uppercase hover:underline min-h-[36px] px-2 flex items-center">
          {t("dashboard.payPage.backToInvoices")}
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-2xl mx-auto">
      {/* Back */}
      <Link href="/dashboard/billing" className="font-mono text-[10px] text-text-muted hover:text-cyan-primary tracking-widest uppercase transition-colors inline-block mb-8 min-h-[36px] px-2 -ml-2 leading-[36px]">
        {t("dashboard.payPage.backToInvoices")}
      </Link>

      {/* Invoice summary */}
      <div className="mb-8 flex flex-col gap-2">
        <BracketLabel variant="default">{t("dashboard.payPage.badge")}</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight">
          {t("dashboard.payPage.heading")}
        </h1>
      </div>

      <div className="p-4 md:p-5 bg-bg-card border border-bg-border mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">{t("dashboard.payPage.invoicePeriod")}</span>
          <span className="font-body text-sm text-text-primary">{period}</span>
        </div>
        <div className="text-left sm:text-right">
          <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase block">{t("dashboard.payPage.amountDue")}</span>
          <span className="font-mono text-xl md:text-2xl font-black text-cyan-primary">{amount} AMD</span>
        </div>
      </div>

      {/* Bank Transfer */}
      {tab === "bank" && (
        <div className="flex flex-col gap-6">
          <p className="font-body text-sm text-text-secondary leading-relaxed">
            {t("dashboard.payPage.transferPre")} <strong className="text-text-primary">{amount} AMD</strong> {t("dashboard.payPage.transferPost")}
          </p>

          <div className="flex flex-col gap-3">
            {[
              { label: t("dashboard.payPage.bankLabels.bank"),        value: BANK.bank    },
              { label: t("dashboard.payPage.bankLabels.accountName"), value: BANK.name    },
              { label: t("dashboard.payPage.bankLabels.accountNo"),   value: BANK.account, copy: true },
              { label: t("dashboard.payPage.bankLabels.iban"),        value: BANK.iban,    copy: true },
              { label: t("dashboard.payPage.bankLabels.swift"),       value: BANK.swift,  copy: true },
            ].map(({ label, value, copy: canCopy }) => (
              <div key={label} className="flex items-center justify-between px-4 py-3 bg-bg-card border border-bg-border gap-3">
                <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                  <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">{label}</span>
                  <span className="font-mono text-xs text-text-primary break-all">{value}</span>
                </div>
                {canCopy && (
                  <button
                    onClick={() => copy(value, label)}
                    className="font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors shrink-0 min-h-[36px] px-2"
                  >
                    {copied === label ? t("dashboard.payPage.copied") : t("dashboard.payPage.copy")}
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Proof upload */}
          <div className="flex flex-col gap-3 pt-2">
            <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              {t("dashboard.payPage.uploadProof")}
            </span>

            <div
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-sm p-8 text-center cursor-pointer transition-colors ${
                file ? "border-cyan-primary/40 bg-cyan-primary/5" : "border-bg-border hover:border-text-muted/40"
              }`}
            >
              {file ? (
                <div className="flex flex-col gap-1">
                  <span className="font-body text-sm text-cyan-primary">{file.name}</span>
                  <span className="font-mono text-[10px] text-text-muted">{(file.size / 1024).toFixed(1)} KB</span>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <span className="font-body text-sm text-text-secondary">{t("dashboard.payPage.dropFile")}</span>
                  <span className="font-mono text-[10px] text-text-muted">{t("dashboard.payPage.fileTypes")}</span>
                </div>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,application/pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>

            {error && (
              <p className="font-mono text-[10px] text-red-400 tracking-wide">{error}</p>
            )}

            <button
              onClick={submitProof}
              disabled={!file || uploading}
              className="px-6 py-3.5 min-h-[44px] bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase hover:bg-cyan-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {uploading ? t("dashboard.payPage.uploading") : t("dashboard.payPage.submit")}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
