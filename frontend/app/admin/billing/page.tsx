"use client";

import { useEffect, useState, useCallback } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import type { InvoiceStatus } from "@/lib/types/entities";

interface AdminInvoice {
  id: string;
  client_id: string;
  assignment_id: string | null;
  solution_name: string | null;
  period_start: string;
  period_end: string;
  due_date: string | null;
  total_amd: number;
  status: InvoiceStatus;
  pdf_url: string | null;
  payment_proof_url: string | null;
  created_at: string;
  client: { id: string; full_name: string; company_name: string | null } | null;
}

interface AdminClient { id: string; full_name: string; company_name: string | null }
interface AdminAssignment { id: string; client_id: string; solution?: { title_en: string } | null }

const STATUS_STYLE: Record<InvoiceStatus, string> = {
  draft:          "text-text-muted      border-bg-border",
  sent:           "text-yellow-400      border-yellow-400/30      bg-yellow-400/5",
  pending_review: "text-orange-400      border-orange-400/30      bg-orange-400/5",
  paid:           "text-emerald-400     border-emerald-400/30     bg-emerald-400/5",
  overdue:        "text-red-400         border-red-400/30         bg-red-400/5",
};

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft:          "Draft",
  sent:           "Sent",
  pending_review: "Review",
  paid:           "Paid",
  overdue:        "Overdue",
};

function fmt(n: number) { return (n ?? 0).toLocaleString() + " AMD"; }
function fmtDate(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
}

export default function AdminBillingPage() {
  const [invoices,     setInvoices]     = useState<AdminInvoice[]>([]);
  const [clients,      setClients]      = useState<AdminClient[]>([]);
  const [assignments,  setAssignments]  = useState<AdminAssignment[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [error,     setError]     = useState<string | null>(null);
  const [showForm,  setShowForm]  = useState(false);
  const [filter,    setFilter]    = useState<string>("all");

  // New invoice form
  const [form, setForm] = useState({
    client_id: "", assignment_id: "", solution_name: "", total_amd: "",
    period_start: "", period_end: "", due_date: "", status: "sent",
  });
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    const url = filter === "all"
      ? "/api/admin/invoices"
      : `/api/admin/invoices?status=${filter}`;
    Promise.all([
      fetch(url).then(r => r.json()),
      fetch("/api/admin/clients-list").then(r => r.json()),
      fetch("/api/admin/solution-assignments").then(r => r.json()),
    ]).then(([inv, c, a]) => {
      setInvoices(Array.isArray(inv) ? inv as AdminInvoice[] : []);
      setClients(Array.isArray(c) ? c as AdminClient[] : []);
      setAssignments(Array.isArray(a) ? a as AdminAssignment[] : []);
      setLoading(false);
    }).catch((e: Error) => { setError(e.message); setLoading(false); });
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function createInvoice() {
    if (!form.client_id) { setFormErr("Client is required."); return; }
    if (!form.total_amd || Number(form.total_amd) <= 0) { setFormErr("Amount must be > 0."); return; }
    setSaving(true);
    setFormErr(null);
    try {
      const res = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          total_amd: Number(form.total_amd),
          assignment_id: form.assignment_id || null,
        }),
      });
      if (!res.ok) {
        const d = await res.json() as { error?: string };
        throw new Error(d.error ?? `HTTP ${res.status}`);
      }
      setShowForm(false);
      setForm({ client_id: "", assignment_id: "", solution_name: "", total_amd: "", period_start: "", period_end: "", due_date: "", status: "sent" });
      load();
    } catch (e) {
      setFormErr((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: InvoiceStatus) {
    await fetch(`/api/admin/invoices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setInvoices(prev => prev.map(i => i.id === id ? { ...i, status } : i));
  }

  // Summary stats
  const totalSent    = invoices.filter(i => i.status === "sent").reduce((s, i) => s + (i.total_amd ?? 0), 0);
  const totalPaid    = invoices.filter(i => i.status === "paid").reduce((s, i) => s + (i.total_amd ?? 0), 0);
  const totalOverdue = invoices.filter(i => i.status === "overdue").reduce((s, i) => s + (i.total_amd ?? 0), 0);

  const inputCls = "w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors";

  return (
    <div className="p-4 md:p-8">
      <div className="pt-4 pb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <BracketLabel variant="default">Admin</BracketLabel>
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
            Billing & Invoices
          </h1>
          <p className="font-mono text-[10px] text-text-muted tracking-widest mt-1">
            Create invoices, track payments, manage billing
          </p>
        </div>
        <Button variant="filled" size="sm" onClick={() => setShowForm(true)}>
          + New Invoice
        </Button>
      </div>

      {/* Summary cards */}
      {!loading && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {[
            { label: "Awaiting Payment", value: totalSent, color: "text-yellow-400" },
            { label: "Paid",             value: totalPaid, color: "text-emerald-400" },
            { label: "Overdue",          value: totalOverdue, color: "text-red-400" },
          ].map(({ label, value, color }) => (
            <div key={label} className="p-4 bg-bg-card border border-bg-border">
              <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase block mb-1">{label}</span>
              <span className={`font-mono text-lg font-bold ${color}`}>{fmt(value)}</span>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-4 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* New invoice form */}
      {showForm && (
        <div className="mb-8 p-6 border border-cyan-primary/20 bg-cyan-primary/5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-widest text-cyan-primary uppercase">
              New Invoice
            </span>
            <button onClick={() => setShowForm(false)}
              className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase">
              Cancel x
            </button>
          </div>

          {formErr && (
            <div className="px-3 py-2 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">{formErr}</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Client *</label>
              <select value={form.client_id} onChange={e => setForm(p => ({ ...p, client_id: e.target.value }))} className={inputCls}>
                <option value="">— select client —</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}{c.company_name ? ` (${c.company_name})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Solution (Assignment)</label>
              <select
                value={form.assignment_id}
                onChange={e => {
                  const a = assignments.find(x => x.id === e.target.value);
                  setForm(p => ({
                    ...p,
                    assignment_id: e.target.value,
                    solution_name: a?.solution?.title_en ?? "",
                  }));
                }}
                className={inputCls}
              >
                <option value="">— select solution —</option>
                {assignments
                  .filter(a => !form.client_id || a.client_id === form.client_id)
                  .map(a => (
                    <option key={a.id} value={a.id}>
                      {a.solution?.title_en ?? a.id.slice(0, 8)}
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Amount (AMD) *</label>
              <input type="number" min={0} value={form.total_amd}
                onChange={e => setForm(p => ({ ...p, total_amd: e.target.value }))}
                className={inputCls} placeholder="150000" />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Status</label>
              <select value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))} className={inputCls}>
                <option value="sent">Sent (notify client)</option>
                <option value="draft">Draft (hidden)</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Period Start</label>
              <input type="date" value={form.period_start}
                onChange={e => setForm(p => ({ ...p, period_start: e.target.value }))}
                className={inputCls} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Period End</label>
              <input type="date" value={form.period_end}
                onChange={e => setForm(p => ({ ...p, period_end: e.target.value }))}
                className={inputCls} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Due Date</label>
              <input type="date" value={form.due_date}
                onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))}
                className={inputCls} />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button variant="filled" size="sm" onClick={() => void createInvoice()} disabled={saving}>
              {saving ? "Creating..." : "Create Invoice"}
            </Button>
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {["all", "draft", "sent", "pending_review", "paid", "overdue"].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`font-mono text-[9px] tracking-widest uppercase px-3 py-2 min-h-[36px] border transition-colors ${
              filter === f
                ? "text-cyan-primary border-cyan-primary/30 bg-cyan-primary/5"
                : "text-text-muted border-bg-border hover:text-text-primary"
            }`}
          >
            {f === "all" ? "All" : STATUS_LABEL[f as InvoiceStatus] ?? f}
          </button>
        ))}
      </div>

      {/* Invoices table */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : invoices.length === 0 ? (
        <div className="border border-dashed border-bg-border py-16 text-center">
          <div className="font-mono text-xs text-text-muted">No invoices found</div>
        </div>
      ) : (
        <div className="overflow-x-auto -mx-4 md:mx-0">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-bg-border">
                {["Client", "Solution", "Period", "Amount", "Due", "Status", "Proof", "Actions"].map(h => (
                  <th key={h} className="text-left py-3 px-4 font-mono text-[10px] tracking-widest text-text-muted uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {invoices.map(inv => {
                const client = inv.client;
                return (
                  <tr key={inv.id} className="border-b border-bg-border/50 hover:bg-bg-card transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-body text-sm text-text-primary">{client?.full_name ?? "—"}</div>
                      {client?.company_name && (
                        <div className="font-mono text-[10px] text-text-muted">{client.company_name}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-body text-sm text-text-secondary max-w-[140px] truncate">
                      {inv.solution_name ?? "—"}
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-text-muted">
                      {fmtDate(inv.period_start)} – {fmtDate(inv.period_end)}
                    </td>
                    <td className="py-3 px-4 font-mono text-sm text-text-primary font-medium">
                      {fmt(inv.total_amd)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-text-muted">
                      {fmtDate(inv.due_date)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={inv.status}
                        onChange={e => void updateStatus(inv.id, e.target.value as InvoiceStatus)}
                        className={`font-mono text-[9px] border px-2 py-1 outline-none bg-transparent cursor-pointer tracking-widest uppercase ${STATUS_STYLE[inv.status]}`}
                      >
                        <option value="draft">Draft</option>
                        <option value="sent">Sent</option>
                        <option value="pending_review">Review</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      {inv.payment_proof_url ? (
                        <a href={inv.payment_proof_url} target="_blank" rel="noopener noreferrer"
                          className="font-mono text-[10px] text-cyan-primary hover:underline tracking-widest uppercase">
                          View
                        </a>
                      ) : (
                        <span className="font-mono text-[10px] text-text-muted">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {inv.status === "pending_review" && (
                        <Button variant="filled" size="sm"
                          onClick={() => void updateStatus(inv.id, "paid")}>
                          Approve
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
