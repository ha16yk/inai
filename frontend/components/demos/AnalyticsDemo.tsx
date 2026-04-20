"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

type Metric = "revenue" | "users" | "conversion" | "retention";
type Range  = "7d" | "30d" | "90d";

const PALETTE: Record<Metric, string> = {
  revenue:    "#00d4d0",
  users:      "#a855f7",
  conversion: "#34d399",
  retention:  "#f59e0b",
};

const RAW_DATA: Record<Metric, Record<Range, number[]>> = {
  revenue:    { "7d": [38,47,42,61,55,72,68],   "30d": [120,135,118,148,160,142,175,182,155,190,178,210], "90d": [520,610,580,720,690,810,780,900,860,1010,970,1120] },
  users:      { "7d": [420,510,490,620,580,710,670], "30d": [2100,2400,2200,2700,2900,2600,3100,3300,2950,3200,3050,3500], "90d": [8500,9800,9200,11000,10500,12200,11800,13500,12900,14800,14100,16000] },
  conversion: { "7d": [3.1,3.8,3.5,4.2,3.9,4.7,4.4],  "30d": [3.8,4.1,3.6,4.5,4.8,4.2,5.0,5.3,4.7,5.1,4.9,5.6],         "90d": [4.2,4.7,4.4,5.1,4.8,5.5,5.2,5.9,5.6,6.2,5.8,6.6]           },
  retention:  { "7d": [71,74,72,78,76,81,79],    "30d": [68,71,70,74,76,73,78,80,77,81,79,83],                             "90d": [65,68,67,71,73,70,74,76,73,78,76,80]                          },
};

const LABELS: Record<Metric, { unit: string; format: (v: number) => string }> = {
  revenue:    { unit: "K AMD", format: (v) => `${v}K` },
  users:      { unit: "visitors", format: (v) => v >= 1000 ? `${(v/1000).toFixed(1)}K` : `${v}` },
  conversion: { unit: "%", format: (v) => `${v}%` },
  retention:  { unit: "%", format: (v) => `${v}%` },
};

const SOURCES = [
  { label: "Organic Search", pct: 38, color: "#00d4d0" },
  { label: "Direct",         pct: 24, color: "#a855f7" },
  { label: "Paid Ads",       pct: 19, color: "#34d399" },
  { label: "Referral",       pct: 12, color: "#f59e0b" },
  { label: "Social",         pct:  7, color: "#60a5fa" },
];

const FUNNEL = [
  { label: "Visitors",   value: 12400 },
  { label: "Leads",      value: 3720  },
  { label: "Qualified",  value: 1488  },
  { label: "Proposals",  value: 596   },
  { label: "Closed Won", value: 179   },
];

function LineChart({ values, color, height = 100 }: { values: number[]; color: string; height?: number }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 600;
  const h = height;
  const pad = 8;
  const xStep = (w - pad * 2) / (values.length - 1);

  const points = values.map((v, i) => ({
    x: pad + i * xStep,
    y: h - pad - ((v - min) / range) * (h - pad * 2),
  }));

  const pathD  = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaD  = `${pathD} L${points[points.length - 1].x},${h - pad} L${pad},${h - pad} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }}>
      <defs>
        <linearGradient id={`grad-${color}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {/* Grid lines */}
      {[0.25, 0.5, 0.75].map((t) => (
        <line key={t} x1={pad} y1={pad + t * (h - pad * 2)} x2={w - pad} y2={pad + t * (h - pad * 2)}
          stroke="rgba(255,255,255,0.04)" strokeWidth="1" />
      ))}

      {/* Area fill */}
      <motion.path
        d={areaD}
        fill={`url(#grad-${color})`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      />

      {/* Line */}
      <motion.path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.8, ease: "easeInOut" }}
      />

      {/* Data points */}
      {points.map((p, i) => (
        <motion.circle
          key={i}
          cx={p.x}
          cy={p.y}
          r="3"
          fill={color}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.6 + i * 0.03, duration: 0.2 }}
        />
      ))}
    </svg>
  );
}

export function AnalyticsDemo() {
  const [metric, setMetric] = useState<Metric>("revenue");
  const [range, setRange]   = useState<Range>("30d");
  const [tab, setTab]       = useState<"overview" | "funnel" | "sources">("overview");

  const values  = RAW_DATA[metric][range];
  const color   = PALETTE[metric];
  const fmt     = LABELS[metric];
  const latest  = values[values.length - 1];
  const prev    = values[values.length - 2];
  const change  = prev ? ((latest - prev) / prev * 100).toFixed(1) : "0.0";
  const isPos   = Number(change) >= 0;
  const avg     = useMemo(() => (values.reduce((s, v) => s + v, 0) / values.length).toFixed(1), [values]);
  const peak    = Math.max(...values);

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ minHeight: 460 }}>
      {/* Metric cards */}
      <div className="grid grid-cols-4 border-b border-bg-border">
        {(Object.keys(PALETTE) as Metric[]).map((m) => {
          const v = RAW_DATA[m][range];
          const l = v[v.length - 1];
          const p = v[v.length - 2];
          const ch = p ? ((l - p) / p * 100).toFixed(1) : "0.0";
          return (
            <button key={m} onClick={() => setMetric(m)}
              className={`flex flex-col gap-0.5 px-3 py-2.5 border-r border-bg-border last:border-r-0 text-left transition-colors ${
                metric === m ? "bg-bg-surface" : "hover:bg-bg-surface/40"
              }`}
            >
              <span className="font-mono text-[8px] tracking-widest uppercase" style={{ color: PALETTE[m] }}>{m}</span>
              <span className="font-mono text-sm font-black tabular-nums" style={{ color: metric === m ? PALETTE[m] : "#e2e8f0" }}>
                {LABELS[m].format(l)}
              </span>
              <span className={`font-mono text-[9px] tabular-nums ${Number(ch) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {Number(ch) >= 0 ? "+" : ""}{ch}%
              </span>
            </button>
          );
        })}
      </div>

      {/* Range + Tab selector */}
      <div className="flex items-center justify-between border-b border-bg-border px-0">
        <div className="flex">
          {(["overview", "funnel", "sources"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase border-r border-bg-border transition-colors ${
                tab === t ? "text-cyan-primary bg-bg-surface" : "text-text-muted hover:text-text-secondary"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex pr-4 gap-1">
          {(["7d", "30d", "90d"] as Range[]).map((r) => (
            <button key={r} onClick={() => setRange(r)}
              className={`font-mono text-[9px] px-3 py-1 tracking-widest uppercase transition-colors ${
                range === r ? "bg-bg-border text-text-primary" : "text-text-muted hover:text-text-secondary"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Overview */}
      {tab === "overview" && (
        <div className="flex-1 flex flex-col gap-0 p-4">
          {/* Main number */}
          <div className="flex items-end gap-3 mb-4">
            <motion.span key={latest + metric} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="font-mono text-4xl font-black tabular-nums" style={{ color }}
            >
              {fmt.format(latest)}
            </motion.span>
            <span className={`font-mono text-sm mb-1 ${isPos ? "text-emerald-400" : "text-red-400"}`}>
              {isPos ? "+" : ""}{change}% vs prev
            </span>
            <span className="font-mono text-[9px] text-text-muted mb-1 ml-auto">avg {fmt.format(parseFloat(avg))} · peak {fmt.format(peak)}</span>
          </div>

          {/* Line chart */}
          <AnimatePresence mode="wait">
            <motion.div key={metric + range} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
              <LineChart values={values} color={color} height={110} />
            </motion.div>
          </AnimatePresence>

          {/* X-axis labels */}
          <div className="flex justify-between mt-1">
            {values.filter((_, i) => i === 0 || i === Math.floor(values.length / 2) || i === values.length - 1).map((_, i) => {
              const labels = range === "7d" ? ["Mon","Thu","Sun"] : range === "30d" ? ["Week 1","Week 2","Week 4"] : ["Month 1","Month 2","Month 3"];
              return <span key={i} className="font-mono text-[8px] text-text-muted">{labels[i]}</span>;
            })}
          </div>
        </div>
      )}

      {/* Funnel */}
      {tab === "funnel" && (
        <div className="flex-1 p-4 flex flex-col gap-3">
          <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Conversion Funnel</span>
          {FUNNEL.map((step, i) => {
            const pct = Math.round((step.value / FUNNEL[0].value) * 100);
            return (
              <div key={step.label} className="flex items-center gap-3">
                <span className="font-mono text-[9px] text-text-muted w-20 shrink-0">{step.label}</span>
                <div className="flex-1 h-6 bg-bg-surface overflow-hidden">
                  <motion.div
                    className="h-full flex items-center px-2"
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.6, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                    style={{ background: `${PALETTE.revenue}${Math.round(255 * (1 - i * 0.15)).toString(16).padStart(2, "0")}` }}
                  >
                    <span className="font-mono text-[9px] text-bg-base font-black tabular-nums whitespace-nowrap">
                      {step.value.toLocaleString()}
                    </span>
                  </motion.div>
                </div>
                <span className="font-mono text-[9px] text-text-muted w-10 text-right">{pct}%</span>
              </div>
            );
          })}
          <p className="font-mono text-[9px] text-text-muted tracking-widest mt-2">
            Overall conversion: {((FUNNEL[4].value / FUNNEL[0].value) * 100).toFixed(1)}% visitor → customer
          </p>
        </div>
      )}

      {/* Sources */}
      {tab === "sources" && (
        <div className="flex-1 p-4 flex flex-col gap-3">
          <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Traffic Sources</span>
          {SOURCES.map((s, i) => (
            <div key={s.label} className="flex items-center gap-3">
              <span className="font-mono text-[9px] text-text-secondary w-24 shrink-0">{s.label}</span>
              <div className="flex-1 h-3 bg-bg-surface overflow-hidden">
                <motion.div
                  className="h-full"
                  initial={{ width: 0 }}
                  animate={{ width: `${s.pct}%` }}
                  transition={{ duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  style={{ background: s.color }}
                />
              </div>
              <span className="font-mono text-[9px] font-black tabular-nums w-8 text-right" style={{ color: s.color }}>{s.pct}%</span>
            </div>
          ))}
          <div className="mt-2 pt-3 border-t border-bg-border flex items-center justify-between">
            <span className="font-mono text-[9px] text-text-muted">Total sessions (30d)</span>
            <span className="font-mono text-sm font-black text-text-primary">32,140</span>
          </div>
        </div>
      )}

      <div className="px-4 py-2 border-t border-bg-border bg-bg-surface">
        <p className="font-mono text-[9px] text-text-muted tracking-widest uppercase">
          CLICK METRICS TO SWITCH · SELECT DATE RANGE · SWITCH TABS TO EXPLORE
        </p>
      </div>
    </div>
  );
}
