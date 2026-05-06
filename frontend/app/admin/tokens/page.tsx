"use client";

import { useEffect, useState, useCallback } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

// ── Types ──────────────────────────────────────────────────────────────────────

interface Metrics {
  totalTokens:   number;
  totalCost:     number;
  todayTokens:   number;
  monthTokens:   number;
  monthCost:     number;
  totalRequests: number;
  avgTokens:     number;
  topUsers:      { user_id: string; tokens: number }[];
  trendData:     { date: string; tokens: number }[];
}

interface UserTierRow {
  user_id:                 string;
  tier:                    string;
  custom_requests_per_min: number | null;
  custom_tokens_per_day:   number | null;
  custom_tokens_per_month: number | null;
  updated_at:              string | null;
  profiles:                { email: string | null; full_name: string | null } | null;
  total_tokens_used:       number;
  total_cost_usd:          number;
}

type Tier = "free" | "standard" | "premium" | "admin";

const TIER_DEFAULTS: Record<Tier, { tokensPerDay: number | null; tokensPerMonth: number | null }> = {
  free:     { tokensPerDay: 10_000,  tokensPerMonth: 100_000 },
  standard: { tokensPerDay: 100_000, tokensPerMonth: 1_000_000 },
  premium:  { tokensPerDay: 500_000, tokensPerMonth: 5_000_000 },
  admin:    { tokensPerDay: null,    tokensPerMonth: null },
};

// ── Mini sparkline ─────────────────────────────────────────────────────────────

function Sparkline({ data }: { data: { date: string; tokens: number }[] }) {
  if (data.length < 2) return null;
  const values = data.map((d) => d.tokens);
  const max = Math.max(...values, 1);
  const W = 280, H = 60;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * W;
    const y = H - (v / max) * H * 0.9 - H * 0.05;
    return `${x},${y}`;
  });
  return (
    <svg width={W} height={H} className="overflow-visible">
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="#00d4d0"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {values.map((v, i) => {
        const x = (i / (values.length - 1)) * W;
        const y = H - (v / max) * H * 0.9 - H * 0.05;
        return (
          <circle key={i} cx={x} cy={y} r="2" fill="#00d4d0" opacity={i === values.length - 1 ? 1 : 0.4} />
        );
      })}
    </svg>
  );
}

// ── Usage bar ─────────────────────────────────────────────────────────────────

function UsageBar({ used, limit }: { used: number; limit: number | null }) {
  const t = useT();
  if (limit == null) return <span className="font-mono text-[9px] text-emerald-400">{t("admin.tokens.unlimited")}</span>;
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const color = pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-400" : "bg-cyan-primary";
  return (
    <div className="flex flex-col gap-1">
      <div className="h-1 w-24 bg-bg-border rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`font-mono text-[9px] ${pct >= 100 ? "text-red-400" : pct >= 80 ? "text-amber-400" : "text-text-muted"}`}>
        {pct}% of {(limit / 1000).toFixed(0)}k
      </span>
    </div>
  );
}

// ── Edit tier modal ─────────────────────────────────────────────────────────────

function EditModal({
  row,
  onClose,
  onSave,
}: {
  row: UserTierRow;
  onClose: () => void;
  onSave: (updated: Partial<UserTierRow> & { user_id: string }) => Promise<void>;
}) {
  const t = useT();
  const [tier, setTier]     = useState<Tier>(row.tier as Tier);
  const [dayLimit, setDay]   = useState(row.custom_tokens_per_day?.toString() ?? "");
  const [monthLimit, setMo]  = useState(row.custom_tokens_per_month?.toString() ?? "");
  const [saving, setSaving]  = useState(false);

  async function handleSave() {
    setSaving(true);
    await onSave({
      user_id:                 row.user_id,
      tier,
      custom_tokens_per_day:   dayLimit   ? parseInt(dayLimit, 10)   : null,
      custom_tokens_per_month: monthLimit ? parseInt(monthLimit, 10) : null,
    });
    setSaving(false);
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-bg-surface border border-bg-border p-5 md:p-6 w-full max-w-md flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <BracketLabel variant="cyan">{t("admin.tokens.modal.title")}</BracketLabel>
          <button onClick={onClose} className="font-mono text-[10px] text-text-muted hover:text-text-primary">✕</button>
        </div>
        <p className="font-mono text-[10px] text-text-muted break-all">
          {row.profiles?.email ?? row.profiles?.full_name ?? row.user_id}
        </p>

        <div className="flex flex-col gap-2">
          <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">{t("admin.tokens.modal.tierLabel")}</label>
          <select
            value={tier}
            onChange={(e) => setTier(e.target.value as Tier)}
            className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary"
          >
            {(["free", "standard", "premium", "admin"] as Tier[]).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex flex-col gap-2 flex-1">
            <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">
              {t("admin.tokens.modal.dailyOverride")}
            </label>
            <input
              type="number"
              placeholder={TIER_DEFAULTS[tier].tokensPerDay?.toString() ?? "Unlimited"}
              value={dayLimit}
              onChange={(e) => setDay(e.target.value)}
              className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary placeholder:text-text-muted/50"
            />
          </div>
          <div className="flex flex-col gap-2 flex-1">
            <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">
              {t("admin.tokens.modal.monthlyOverride")}
            </label>
            <input
              type="number"
              placeholder={TIER_DEFAULTS[tier].tokensPerMonth?.toString() ?? "Unlimited"}
              value={monthLimit}
              onChange={(e) => setMo(e.target.value)}
              className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary placeholder:text-text-muted/50"
            />
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="bg-cyan-primary/10 border border-cyan-primary text-cyan-primary font-mono text-xs tracking-widest uppercase px-4 py-2.5 min-h-[44px] hover:bg-cyan-primary/20 transition-colors disabled:opacity-50"
        >
          {saving ? t("admin.tokens.modal.saving") : t("admin.tokens.modal.save")}
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TokensPage() {
  const t = useT();
  const [metrics, setMetrics]     = useState<Metrics | null>(null);
  const [tiers, setTiers]         = useState<UserTierRow[]>([]);
  const [days, setDays]           = useState(30);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [editRow, setEditRow]     = useState<UserTierRow | null>(null);
  const [tierFilter, setTierFilter] = useState<string>("all");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, tRes] = await Promise.all([
        fetch(`/api/admin/token-usage?days=${days}`),
        fetch("/api/admin/user-tiers"),
      ]);

      if (!mRes.ok) {
        const body = await mRes.json().catch(() => ({}));
        throw new Error(`Token usage: ${body.error ?? mRes.statusText}`);
      }
      if (!tRes.ok) {
        const body = await tRes.json().catch(() => ({}));
        throw new Error(`User tiers: ${body.error ?? tRes.statusText}`);
      }

      const [m, t] = await Promise.all([mRes.json(), tRes.json()]) as [Metrics, UserTierRow[]];
      setMetrics(m);
      setTiers(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => { void fetchData(); }, [fetchData]);

  async function handleSaveTier(updated: Partial<UserTierRow> & { user_id: string }) {
    const res = await fetch("/api/admin/user-tiers", {
      method:  "PATCH",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(updated),
    });
    if (res.ok) await fetchData();
  }

  const filteredTiers = tierFilter === "all"
    ? tiers
    : tiers.filter((r) => r.tier === tierFilter);

  return (
    <div className="flex flex-col gap-8 p-4 md:p-8 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex flex-col gap-2">
          <BracketLabel variant="cyan">{t("admin.tokens.badge")}</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
            {t("admin.tokens.heading")}
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`font-mono text-[9px] tracking-widest uppercase px-3 py-2 min-h-[36px] border transition-colors ${
                days === d
                  ? "border-cyan-primary text-cyan-primary bg-cyan-primary/10"
                  : "border-bg-border text-text-muted hover:border-text-muted"
              }`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border border-red-500/30 bg-red-500/10 px-4 py-3 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t("admin.tokens.stats.tokensToday"), value: loading ? "—" : (metrics?.todayTokens ?? 0).toLocaleString(),  sub: t("admin.tokens.stats.tokens") },
          { label: t("admin.tokens.stats.costThisMonth"), value: loading ? "—" : `$${(metrics?.monthCost ?? 0).toFixed(4)}`,   sub: t("admin.tokens.stats.usd") },
          { label: t("admin.tokens.stats.avgPerRequest"), value: loading ? "—" : (metrics?.avgTokens ?? 0).toLocaleString(),   sub: t("admin.tokens.stats.tokens") },
          { label: t("admin.tokens.stats.totalRequests"), value: loading ? "—" : (metrics?.totalRequests ?? 0).toLocaleString(), sub: t("admin.tokens.stats.allTime") },
        ].map(({ label, value, sub }) => (
          <div key={label} className="flex flex-col gap-2 p-5 border border-bg-border bg-bg-card">
            <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase">{label}</span>
            <span className="font-display text-2xl font-black text-text-primary tabular-nums">{value}</span>
            <span className="font-mono text-[10px] text-text-muted">{sub}</span>
          </div>
        ))}
      </div>

      {/* Trend chart */}
      <div className="border border-bg-border bg-bg-card p-4 md:p-6 flex flex-col gap-4">
        <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase">
          {t("admin.tokens.trendTitle")} {days} {t("admin.tokens.days")}
        </span>
        {loading ? (
          <div className="h-16 flex items-center justify-center font-mono text-[10px] text-text-muted">
            Loading…
          </div>
        ) : metrics?.trendData.length ? (
          <>
            <Sparkline data={metrics.trendData} />
            <div className="flex items-center justify-between font-mono text-[9px] text-text-muted">
              <span>{new Date(Date.now() - days * 86400000).toLocaleDateString("en-CA")}</span>
              <span>{new Date().toLocaleDateString("en-CA")}</span>
            </div>
          </>
        ) : (
          <p className="font-mono text-[10px] text-text-muted">{t("admin.tokens.noData")}</p>
        )}
      </div>

      {/* Top users */}
      {metrics && metrics.topUsers.length > 0 && (
        <div className="border border-bg-border bg-bg-card flex flex-col">
          <div className="px-4 md:px-6 py-4 border-b border-bg-border">
            <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              {t("admin.tokens.topUsers")} {days} {t("admin.tokens.days")}
            </span>
          </div>
          {metrics.topUsers.map(({ user_id, tokens }, i) => {
            const max = metrics.topUsers[0].tokens;
            const pct = Math.round((tokens / max) * 100);
            return (
              <div key={user_id} className="flex items-center gap-3 sm:gap-4 px-4 md:px-6 py-3 border-b border-bg-border/50 last:border-b-0 flex-wrap">
                <span className="font-mono text-[10px] text-text-muted w-4">{i + 1}</span>
                <span className="font-mono text-[10px] text-text-secondary flex-1 min-w-[120px] truncate">{user_id}</span>
                <div className="w-32 flex flex-col gap-1 shrink-0">
                  <div className="h-1 bg-bg-border rounded-full overflow-hidden">
                    <div className="h-full bg-cyan-primary rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="font-mono text-[9px] text-text-muted tabular-nums">
                    {tokens.toLocaleString()} {t("admin.tokens.stats.tokens")}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* User tiers table */}
      <div className="border border-bg-border bg-bg-card flex flex-col">
        <div className="px-4 md:px-6 py-4 border-b border-bg-border flex items-center justify-between gap-4 flex-wrap">
          <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
            {t("admin.tokens.userRateLimits")}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {["all", "free", "standard", "premium", "admin"].map((t) => (
              <button
                key={t}
                onClick={() => setTierFilter(t)}
                className={`font-mono text-[9px] tracking-widest uppercase px-3 py-2 min-h-[36px] border transition-colors ${
                  tierFilter === t
                    ? "border-cyan-primary text-cyan-primary bg-cyan-primary/10"
                    : "border-bg-border text-text-muted hover:border-text-muted"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="px-4 md:px-6 py-8 font-mono text-[10px] text-text-muted">{t("admin.analytics.loading")}</div>
        ) : filteredTiers.length === 0 ? (
          <div className="px-4 md:px-6 py-8 font-mono text-[10px] text-text-muted">{t("admin.tokens.noUsers")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px]">
              <thead>
                <tr className="border-b border-bg-border">
                  {[
                    t("admin.tokens.tableHeaders.user"),
                    t("admin.tokens.tableHeaders.tier"),
                    t("admin.tokens.tableHeaders.tokensUsed"),
                    t("admin.tokens.tableHeaders.cost"),
                    t("admin.tokens.tableHeaders.dailyLimit"),
                    t("admin.tokens.tableHeaders.monthlyLimit"),
                    "",
                  ].map((h) => (
                    <th key={h} className="px-5 py-3 text-left font-mono text-[9px] tracking-widest text-text-muted uppercase">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredTiers.map((row) => {
                  const defaults = TIER_DEFAULTS[row.tier as Tier] ?? TIER_DEFAULTS.free;
                  const dayLimit = row.custom_tokens_per_day ?? defaults.tokensPerDay;
                  const moLimit  = row.custom_tokens_per_month ?? defaults.tokensPerMonth;
                  return (
                    <tr key={row.user_id} className="border-b border-bg-border/50 last:border-b-0 hover:bg-bg-border/10">
                      <td className="px-5 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-xs text-text-primary">
                            {row.profiles?.full_name ?? row.profiles?.email ?? "—"}
                          </span>
                          {row.profiles?.full_name && row.profiles?.email && (
                            <span className="font-mono text-[9px] text-text-muted">{row.profiles.email}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`font-mono text-[9px] px-2 py-0.5 border tracking-widest uppercase ${
                          row.tier === "admin"   ? "border-orange-400/40 text-orange-400 bg-orange-400/10" :
                          row.tier === "premium" ? "border-purple-400/40 text-purple-400 bg-purple-400/10" :
                          row.tier === "standard"? "border-cyan-primary/40 text-cyan-primary bg-cyan-primary/10" :
                                                   "border-bg-border text-text-muted"
                        }`}>
                          {row.tier}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`font-mono text-xs tabular-nums ${row.total_tokens_used > 0 ? "text-text-primary" : "text-text-muted"}`}>
                          {row.total_tokens_used.toLocaleString()}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`font-mono text-xs tabular-nums ${row.total_cost_usd > 0 ? "text-emerald-400" : "text-text-muted"}`}>
                          ${row.total_cost_usd.toFixed(4)}
                        </span>
                      </td>
                      <td className="px-5 py-3">
                        <UsageBar used={row.total_tokens_used} limit={dayLimit} />
                      </td>
                      <td className="px-5 py-3">
                        <UsageBar used={row.total_tokens_used} limit={moLimit} />
                      </td>
                      <td className="px-5 py-3">
                        <button
                          onClick={() => setEditRow(row)}
                          className="font-mono text-[9px] tracking-widest text-text-muted hover:text-cyan-primary border border-bg-border hover:border-cyan-primary/40 px-3 py-2 min-h-[36px] transition-colors uppercase"
                        >
                          {t("admin.tokens.editTier")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editRow && (
        <EditModal
          row={editRow}
          onClose={() => setEditRow(null)}
          onSave={handleSaveTier}
        />
      )}
    </div>
  );
}
