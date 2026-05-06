"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/api/client";
import type { InvoiceStatus } from "@/lib/types/entities";
import { useT } from "@/lib/i18n";

interface Invoice {
  id: string;
  solution_name: string | null;
  period_start: string;
  period_end: string;
  due_date: string | null;
  total_amd: number;
  status: InvoiceStatus;
  pdf_url: string | null;
  payment_proof_url: string | null;
  assignment_id: string | null;
  created_at: string;
}


const STATUS_COLOR: Record<InvoiceStatus, string> = {
  draft:          "text-text-muted",
  sent:           "text-yellow-400",
  pending_review: "text-orange-400",
  paid:           "text-emerald-400",
  overdue:        "text-red-400",
  cancelled:      "text-text-muted line-through",
};

function fmtDate(s: string | null) {
  if (!s) return null;
  return new Date(s).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
}

function fmtPeriod(start: string, end: string) {
  const s = new Date(start);
  const e = new Date(end);
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return s.toLocaleDateString("en", { month: "long", year: "numeric" });
  }
  return `${fmtDate(start)} – ${fmtDate(end)}`;
}

export default function BillingPage() {
  const t = useT();
  const STATUS_LABEL: Record<InvoiceStatus, string> = {
    draft:          t("dashboard.invoiceStatuses.draft"),
    sent:           t("dashboard.invoiceStatuses.sent"),
    pending_review: t("dashboard.invoiceStatuses.pending_review"),
    paid:           t("dashboard.invoiceStatuses.paid"),
    overdue:        t("dashboard.invoiceStatuses.overdue"),
    cancelled:      t("dashboard.invoiceStatuses.cancelled"),
  };
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/client/invoices")
      .then(r => r.json())
      .then((d: Invoice[]) => {
        setInvoices(Array.isArray(d) ? d : []);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  const unpaid      = invoices.filter(i => i.status === "sent" || i.status === "overdue");
  const totalUnpaid = unpaid.reduce((s, i) => s + (i.total_amd ?? 0), 0);

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <div className="pt-4 pb-8 flex flex-col gap-2">
        <BracketLabel variant="default">{t("dashboard.billing.badge")}</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight">
          {t("dashboard.billing.heading")}
        </h1>
      </div>

      {error && (
        <div className="mb-6 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Unpaid banner */}
      {!loading && unpaid.length > 0 && (
        <div className="mb-8 p-4 border border-yellow-500/30 bg-yellow-500/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] text-yellow-400 tracking-widest uppercase block mb-1">
              {t("dashboard.paymentDue")}
            </span>
            <span className="font-body text-sm text-text-primary">
              {t("dashboard.billing.youHave")} <strong>{unpaid.length}</strong> {unpaid.length > 1 ? t("dashboard.billing.unpaidInvoices") : t("dashboard.billing.unpaidInvoice")} {t("dashboard.billing.totalling")}{" "}
              <strong className="text-yellow-400">{totalUnpaid.toLocaleString()} AMD</strong>.
            </span>
          </div>
          <Link href={`/dashboard/billing/pay/${unpaid[0].id}`}>
            <Button variant="filled" size="sm">{t("dashboard.payNow")}</Button>
          </Link>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : invoices.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-bg-border">
          <p className="font-body text-sm text-text-secondary">{t("dashboard.noInvoices")}</p>
          <p className="font-mono text-[10px] text-text-muted mt-1 tracking-widest">
            {t("dashboard.billing.noInvoicesNote")}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {invoices.map(inv => {
            const isOverdue = inv.status === "overdue";
            const status    = inv.status as InvoiceStatus;
            return (
              <div
                key={inv.id}
                className={`flex flex-col sm:flex-row sm:items-center gap-4 px-4 md:px-5 py-4 bg-bg-card border ${
                  isOverdue ? "border-red-500/30 bg-red-500/5" : "border-bg-border"
                }`}
              >
                {/* Info */}
                <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                  {inv.solution_name && (
                    <span className="font-body text-sm text-text-primary font-medium">
                      {inv.solution_name}
                    </span>
                  )}
                  <span className="font-mono text-xs text-text-muted">
                    {fmtPeriod(inv.period_start, inv.period_end)}
                  </span>
                  {inv.due_date && (
                    <span className={`font-mono text-[10px] ${isOverdue ? "text-red-400" : "text-text-muted"}`}>
                      {t("dashboard.due")} {fmtDate(inv.due_date)}{isOverdue && ` — ${t("dashboard.billing.overdue")}`}
                    </span>
                  )}
                </div>

                {/* Amount */}
                <span className="font-mono text-base font-bold text-text-primary sm:w-36 shrink-0">
                  {(inv.total_amd ?? 0).toLocaleString()} AMD
                </span>

                {/* Status */}
                <span className={`font-mono text-[10px] tracking-widest uppercase sm:w-32 shrink-0 ${STATUS_COLOR[status] ?? "text-text-muted"}`}>
                  {STATUS_LABEL[status] ?? status}
                </span>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {inv.pdf_url && (
                    <a href={inv.pdf_url} target="_blank" rel="noopener noreferrer">
                      <Button variant="outlined" size="sm">{t("dashboard.billing.pdf")}</Button>
                    </a>
                  )}
                  {(status === "sent" || status === "overdue") && (
                    <Link href={`/dashboard/billing/pay/${inv.id}`}>
                      <Button variant="filled" size="sm">{t("dashboard.billing.pay")}</Button>
                    </Link>
                  )}
                  {status === "pending_review" && (
                    <Link href={`/dashboard/billing/pay/${inv.id}`}>
                      <Button variant="outlined" size="sm">{t("dashboard.updateProof")}</Button>
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
