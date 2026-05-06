"use client";

import { Fragment, useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

interface Lead {
  id: string;
  name: string;
  email: string;
  company: string | null;
  phone: string | null;
  status: string;
  qualification_score: number | null;
  source: string;
  follow_up_count: number;
  created_at: string;
  message: string | null;
}

const STATUSES = ["all", "new", "contacted", "qualified", "converted"] as const;
type Status = (typeof STATUSES)[number];

const STATUS_STYLES: Record<string, string> = {
  new:       "text-text-muted   border-bg-border",
  contacted: "text-blue-400     border-blue-400/30   bg-blue-400/5",
  qualified: "text-yellow-400   border-yellow-400/30 bg-yellow-400/5",
  converted: "text-cyan-primary border-cyan-primary/30 bg-cyan-primary/5",
};

const STATUS_COUNTS: Record<string, string> = {
  all:       "border-text-secondary text-text-primary bg-bg-card",
  new:       "border-text-muted text-text-muted",
  contacted: "border-blue-400/40 text-blue-400",
  qualified: "border-yellow-400/40 text-yellow-400",
  converted: "border-cyan-primary/40 text-cyan-primary",
};

function ScoreDots({ score }: { score: number | null }) {
  if (score === null) return <span className="font-mono text-[10px] text-text-muted">—</span>;
  const filled = Math.round(score / 20); // 0-100 → 0-5 dots
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="size-1.5 rounded-full"
          style={{ background: i < filled ? "#00d4d0" : "#1a1a2e" }}
        />
      ))}
      <span className="font-mono text-[9px] text-text-muted ml-1">{score}</span>
    </div>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function ClientsContent() {
  const t = useT();
  const searchParams = useSearchParams();
  const [leads, setLeads]               = useState<Lead[]>([]);
  const [loading, setLoading]           = useState(true);
  const [activeStatus, setActiveStatus] = useState<Status>(
    (searchParams.get("status") as Status) ?? "all",
  );
  const [query, setQuery]               = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [expanded, setExpanded]         = useState<string | null>(null);

  // Debounce search: only fire the API call 300ms after the user stops typing.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback((status: Status, q: string) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    fetch(`/api/clients/leads?${params}`)
      .then((r) => r.json())
      .then((d) => { setLeads(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => { load(activeStatus, debouncedQuery); }, [activeStatus, debouncedQuery, load]);

  async function updateStatus(id: string, status: string) {
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    await fetch(`/api/clients/leads/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  // Count per status from current loaded list (rough) — just show filtered count
  const counts: Record<Status, number> = {
    all: leads.length,
    new: leads.filter((l) => l.status === "new").length,
    contacted: leads.filter((l) => l.status === "contacted").length,
    qualified: leads.filter((l) => l.status === "qualified").length,
    converted: leads.filter((l) => l.status === "converted").length,
  };

  return (
    <div className="p-4 md:p-8 flex flex-col gap-6 max-w-6xl">
      {/* Header */}
      <div className="pt-2">
        <BracketLabel variant="default">{t("admin.clients.badge")}</BracketLabel>
        <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
          {t("admin.clients.heading")}
        </h1>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        {/* Status tabs */}
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setActiveStatus(s)}
              className={`font-mono text-[10px] tracking-widest uppercase px-3 py-2 min-h-[40px] border transition-colors duration-150 ${
                activeStatus === s
                  ? STATUS_COUNTS[s]
                  : "border-bg-border text-text-muted hover:border-text-muted"
              }`}
            >
              {s === "all" ? t("admin.clients.statusAll") : s}{" "}
              <span className="opacity-60">({counts[s]})</span>
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative max-w-full sm:max-w-sm">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("admin.clients.searchPlaceholder")}
            className="w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2 pl-8 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors"
          />
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-xs">⌕</span>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <div className="py-16 text-center font-mono text-sm text-text-muted border border-bg-border">
          {t("admin.clients.noLeads")}
        </div>
      ) : (
        <>
          {/* Mobile card view */}
          <div className="flex flex-col gap-2 md:hidden">
            {leads.map((lead) => {
              const isOpen = expanded === lead.id;
              return (
                <div key={lead.id} className="border border-bg-border bg-bg-card">
                  <button
                    type="button"
                    onClick={() => setExpanded((p) => (p === lead.id ? null : lead.id))}
                    className="w-full text-left px-4 py-3 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-body text-sm text-text-primary truncate">{lead.name}</p>
                        <p className="font-mono text-[10px] text-text-muted truncate">{lead.email}</p>
                      </div>
                      <span
                        className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border shrink-0 ${
                          STATUS_STYLES[lead.status] ?? STATUS_STYLES.new
                        }`}
                      >
                        {lead.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      {lead.company && (
                        <span className="font-body text-xs text-text-secondary">{lead.company}</span>
                      )}
                      <span className="font-mono text-[10px] text-text-muted uppercase tracking-wide">
                        {lead.source}
                      </span>
                      <ScoreDots score={lead.qualification_score} />
                      <span className="font-mono text-[10px] text-text-muted ml-auto">
                        {timeAgo(lead.created_at)}
                      </span>
                    </div>
                  </button>
                  <div className="px-4 pb-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={lead.status}
                      onChange={(e) => void updateStatus(lead.id, e.target.value)}
                      className="bg-bg-base border border-bg-border text-text-secondary font-mono text-xs px-2 py-2 min-h-[40px] outline-none hover:border-text-muted transition-colors"
                    >
                      {STATUSES.filter((s) => s !== "all").map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  {isOpen && (
                    <div className="border-t border-bg-border/60 px-4 py-3 flex flex-col gap-2 bg-bg-base/30">
                      {lead.phone && (
                        <p className="font-mono text-xs text-text-secondary">
                          <span className="text-text-muted">{t("admin.clients.phone")} </span>{lead.phone}
                        </p>
                      )}
                      {lead.message ? (
                        <p className="font-body text-xs text-text-secondary leading-relaxed">
                          <span className="font-mono text-text-muted">{t("admin.clients.message")} </span>
                          {lead.message}
                        </p>
                      ) : (
                        <p className="font-mono text-xs text-text-muted italic">{t("admin.clients.noMessage")}</p>
                      )}
                      <p className="font-mono text-[10px] text-text-muted">
                        {t("admin.clients.followUps")} {lead.follow_up_count} · {t("admin.clients.submittedLabel")} {new Date(lead.created_at).toLocaleString()}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop/tablet table view */}
          <div className="hidden md:block border border-bg-border overflow-x-auto">
            <table className="w-full min-w-[800px]">
              <thead>
                <tr className="border-b border-bg-border bg-bg-card">
                  {[
                    t("admin.clients.tableHeaders.name"),
                    t("admin.clients.tableHeaders.company"),
                    t("admin.clients.tableHeaders.source"),
                    t("admin.clients.tableHeaders.score"),
                    t("admin.clients.tableHeaders.status"),
                    t("admin.clients.tableHeaders.submitted"),
                    "",
                  ].map((h) => (
                    <th
                      key={h}
                      className="text-left py-2.5 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <Fragment key={lead.id}>
                    <tr
                      onClick={() => setExpanded((p) => (p === lead.id ? null : lead.id))}
                      className="border-b border-bg-border/50 hover:bg-bg-card transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div>
                          <p className="font-body text-sm text-text-primary">{lead.name}</p>
                          <p className="font-mono text-[10px] text-text-muted">{lead.email}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-body text-xs text-text-secondary">
                        {lead.company ?? "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-[10px] text-text-muted uppercase tracking-wide">
                        {lead.source}
                      </td>
                      <td className="py-3 px-4">
                        <ScoreDots score={lead.qualification_score} />
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border ${
                            STATUS_STYLES[lead.status] ?? STATUS_STYLES.new
                          }`}
                        >
                          {lead.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[10px] text-text-muted">
                        {timeAgo(lead.created_at)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={lead.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => void updateStatus(lead.id, e.target.value)}
                          className="bg-bg-base border border-bg-border text-text-secondary font-mono text-[10px] px-2 py-1 outline-none hover:border-text-muted transition-colors"
                        >
                          {STATUSES.filter((s) => s !== "all").map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>

                    {/* Expanded row */}
                    {expanded === lead.id && (
                      <tr key={`${lead.id}-exp`} className="border-b border-bg-border/50 bg-bg-card/50">
                        <td colSpan={7} className="px-4 py-4">
                          <div className="flex flex-col gap-2">
                            {lead.phone && (
                              <p className="font-mono text-xs text-text-secondary">
                                <span className="text-text-muted">{t("admin.clients.phone")} </span>{lead.phone}
                              </p>
                            )}
                            {lead.message ? (
                              <p className="font-body text-xs text-text-secondary leading-relaxed max-w-2xl">
                                <span className="font-mono text-text-muted">{t("admin.clients.message")} </span>
                                {lead.message}
                              </p>
                            ) : (
                              <p className="font-mono text-xs text-text-muted italic">{t("admin.clients.noMessage")}</p>
                            )}
                            <p className="font-mono text-[10px] text-text-muted">
                              {t("admin.clients.followUps")} {lead.follow_up_count} · {t("admin.clients.submittedLabel")} {new Date(lead.created_at).toLocaleString()}
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function ClientsLoading() {
  const t = useT();
  return <div className="p-4 md:p-8 font-mono text-xs text-text-muted animate-pulse">{t("admin.clients.loading")}</div>;
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<ClientsLoading />}>
      <ClientsContent />
    </Suspense>
  );
}
