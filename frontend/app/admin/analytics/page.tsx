"use client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

interface AnalyticsData {
  labels:         string[];
  revenue:        number[];
  leads:          number[];
  activeClients:  number;
  currentMRR:     number;
  mrrDelta:       string | null;
  conversionPct:  number;
  apiCostAMD:     number;
  topSolutions:   { name: string; views: number }[];
}

function BarChart({ data, labels, color = "#00d4d0" }: { data: number[]; labels: string[]; color?: string }) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-2 h-28">
      {data.map((v, i) => (
        <div key={i} className="flex flex-col items-center gap-1 flex-1">
          <div
            className="w-full origin-bottom rounded-t-sm"
            style={{ height: `${(v / max) * 88}px`, backgroundColor: color, opacity: 0.7 + (i / data.length) * 0.3 }}
          />
          <span className="font-mono text-[8px] text-text-muted">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

type ChartKey = "revenue" | "leads";

export default function AnalyticsPage() {
  const t = useT();
  const [data,    setData]    = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [activeChart, setActiveChart] = useState<ChartKey>("revenue");

  useEffect(() => {
    fetch("/api/admin/analytics")
      .then(r => r.ok ? r.json() as Promise<AnalyticsData> : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(d => { setData(d); setLoading(false); })
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  }, []);

  const chartMap: Record<ChartKey, { data: number[]; color: string; unit: string; label: string }> = {
    revenue: { data: data?.revenue ?? [], color: "#00d4d0", unit: "",  label: t("admin.analytics.charts.revenue") },
    leads:   { data: data?.leads   ?? [], color: "#34d399", unit: "",  label: t("admin.analytics.charts.leads") },
  };

  const active = chartMap[activeChart];

  const statCards = data ? [
    {
      label: t("admin.analytics.stats.mrr"),
      value: data.currentMRR.toLocaleString(),
      delta: data.mrrDelta ? `${Number(data.mrrDelta) >= 0 ? "+" : ""}${data.mrrDelta}%` : "—",
      up:    data.mrrDelta ? Number(data.mrrDelta) >= 0 : true,
    },
    {
      label: t("admin.analytics.stats.activeClients"),
      value: String(data.activeClients),
      delta: t("admin.analytics.stats.activeAssignments"),
      up: true,
    },
    {
      label: t("admin.analytics.stats.apiCost"),
      value: data.apiCostAMD.toLocaleString(),
      delta: t("admin.analytics.stats.thisMonth"),
      up: false,
    },
    {
      label: t("admin.analytics.stats.leadConversion"),
      value: `${data.conversionPct}%`,
      delta: t("admin.analytics.stats.ofAllLeads"),
      up: true,
    },
  ] : [];

  return (
    <div className="flex flex-col gap-8 p-4 md:p-8 max-w-6xl">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <BracketLabel variant="cyan">{t("admin.analytics.badge")}</BracketLabel>
        <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
          {t("admin.analytics.heading")}
        </h1>
        <p className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
          {t("admin.analytics.subtitle")}
        </p>
      </div>

      {error && (
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {t("admin.analytics.failedToLoad")} {error}
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-2 p-5 border border-bg-border bg-bg-card animate-pulse">
                <div className="h-2 w-16 bg-bg-border rounded" />
                <div className="h-7 w-20 bg-bg-border rounded" />
                <div className="h-2 w-12 bg-bg-border rounded" />
              </div>
            ))
          : statCards.map(({ label, value, delta, up }) => (
              <div key={label} className="flex flex-col gap-2 p-5 border border-bg-border bg-bg-card">
                <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase">{label}</span>
                <span className="font-display text-2xl font-black text-text-primary tabular-nums">{value}</span>
                <span className={`font-mono text-[10px] tracking-wide ${up ? "text-emerald-400" : "text-amber-400"}`}>
                  {delta}
                </span>
              </div>
            ))
        }
      </div>

      {/* Chart section */}
      <div className="border border-bg-border bg-bg-card p-4 md:p-6 flex flex-col gap-6">
        <div className="flex items-center gap-2 flex-wrap">
          {(Object.keys(chartMap) as ChartKey[]).map(k => (
            <button
              key={k}
              onClick={() => setActiveChart(k)}
              className={`font-mono text-[9px] tracking-widest uppercase px-3 py-2 min-h-[36px] border transition-colors duration-200 ${
                activeChart === k
                  ? "border-cyan-primary text-cyan-primary bg-cyan-primary/10"
                  : "border-bg-border text-text-muted hover:border-text-muted"
              }`}
            >
              {chartMap[k].label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-28 flex items-center justify-center font-mono text-[10px] text-text-muted">
            {t("admin.analytics.loading")}
          </div>
        ) : (
          <>
            <BarChart data={active.data} labels={data?.labels ?? []} color={active.color} />
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {active.data.map((v, i) => (
                <div key={i} className="flex flex-col gap-1">
                  <span className="font-mono text-xs font-bold text-text-primary tabular-nums">
                    {active.unit}{v.toLocaleString()}
                  </span>
                  <span className="font-mono text-[8px] text-text-muted">{data?.labels[i]}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Top solutions table */}
      <div className="border border-bg-border bg-bg-card flex flex-col">
        <div className="px-4 md:px-6 py-4 border-b border-bg-border">
          <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
            {t("admin.analytics.topSolutions")}
          </span>
        </div>
        {loading ? (
          <div className="px-6 py-6 font-mono text-[10px] text-text-muted animate-pulse">{t("admin.analytics.loading")}</div>
        ) : !data?.topSolutions.length ? (
          <div className="px-6 py-6 font-mono text-[10px] text-text-muted">{t("admin.analytics.noSolutions")}</div>
        ) : (
          <div className="flex flex-col">
            {data.topSolutions.map(({ name, views }, i) => {
              const maxViews = Math.max(...data.topSolutions.map(s => s.views), 1);
              const pct = Math.round((views / maxViews) * 100);
              return (
                <div key={i} className="flex items-center gap-3 sm:gap-4 px-4 md:px-6 py-4 border-b border-bg-border/50 last:border-b-0 flex-wrap">
                  <span className="font-mono text-[10px] text-text-muted w-4 tabular-nums">{i + 1}</span>
                  <span className="font-body text-sm text-text-primary flex-1 min-w-[120px]">{name}</span>
                  <span className="font-mono text-xs text-text-secondary tabular-nums sm:w-20 text-right">
                    {views > 0 ? `${views.toLocaleString()} ${t("admin.analytics.views")}` : t("admin.analytics.noViews")}
                  </span>
                  <div className="w-20 flex flex-col gap-1 shrink-0">
                    <div className="h-1 bg-bg-border rounded-full overflow-hidden">
                      <div className="h-full bg-cyan-primary rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
