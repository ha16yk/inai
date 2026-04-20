"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

const INDUSTRIES = ["SaaS / Tech", "E-commerce", "Finance", "Healthcare", "Manufacturing", "Real Estate", "Education"];
const SIZES = ["1–10", "11–50", "51–200", "201–1000", "1000+"];
const BUDGETS = ["< $1K/mo", "$1K–$5K", "$5K–$20K", "$20K–$100K", "$100K+"];
const TIMELINES = ["Just exploring", "3–6 months", "1–3 months", "< 1 month", "ASAP / Active"];
const ROLES = ["Individual", "Manager", "Director", "VP", "C-Suite / Owner"];

const weights = {
  industry: [0.6, 0.7, 0.75, 0.65, 0.7, 0.6, 0.55],
  size:     [0.3, 0.5, 0.7, 0.85, 1.0],
  budget:   [0.15, 0.4, 0.7, 0.88, 1.0],
  timeline: [0.1, 0.45, 0.7, 0.88, 1.0],
  role:     [0.2, 0.5, 0.7, 0.85, 1.0],
};

function calcScore(vals: Record<string, number>) {
  if (Object.values(vals).some((v) => v === -1)) return null;
  const raw =
    weights.industry[vals.industry] * 0.15 +
    weights.size[vals.size]         * 0.2  +
    weights.budget[vals.budget]     * 0.35 +
    weights.timeline[vals.timeline] * 0.2  +
    weights.role[vals.role]         * 0.1;
  return Math.round(raw * 100);
}

function getVerdict(score: number) {
  if (score >= 80) return { label: "Hot Lead", color: "#22c55e", bg: "#16a34a22", advice: "Assign to senior sales rep immediately. High intent and budget match." };
  if (score >= 60) return { label: "Warm Lead", color: "#f59e0b", bg: "#d9770622", advice: "Nurture with case studies. Schedule a discovery call within 48 hours." };
  if (score >= 35) return { label: "Cool Lead", color: "#60a5fa", bg: "#3b82f622", advice: "Add to email sequence. Re-evaluate in 30 days." };
  return { label: "Not Ready", color: "#6b7280", bg: "#6b728022", advice: "Too early. Place in long-term nurture campaign." };
}

const BARS = [
  { key: "industry", label: "Industry Fit",   options: INDUSTRIES },
  { key: "size",     label: "Company Size",   options: SIZES },
  { key: "budget",   label: "Budget Range",   options: BUDGETS },
  { key: "timeline", label: "Buy Timeline",   options: TIMELINES },
  { key: "role",     label: "Decision Maker", options: ROLES },
] as const;

export function LeadScoringDemo() {
  const [vals, setVals] = useState<Record<string, number>>({
    industry: -1, size: -1, budget: -1, timeline: -1, role: -1,
  });
  const [displayScore, setDisplayScore] = useState<number | null>(null);
  const score = calcScore(vals);

  // Animate score counter
  useEffect(() => {
    if (score === null) { setDisplayScore(null); return; }
    let start = displayScore ?? 0;
    const end = score;
    if (start === end) return;
    const step = end > start ? 1 : -1;
    const id = setInterval(() => {
      start += step * 2;
      if ((step > 0 && start >= end) || (step < 0 && start <= end)) {
        setDisplayScore(end);
        clearInterval(id);
      } else {
        setDisplayScore(start);
      }
    }, 12);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score]);

  const verdict = displayScore !== null ? getVerdict(displayScore) : null;

  return (
    <div className="flex flex-col gap-5 p-5 bg-bg-base border border-bg-border" style={{ minHeight: 420 }}>
      <div className="font-mono text-[9px] tracking-widest text-cyan-primary uppercase">Lead Scoring Engine</div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 flex-1">
        {BARS.map(({ key, label, options }) => (
          <div key={key} className="flex flex-col gap-2">
            <span className="font-mono text-[9px] tracking-widest uppercase text-text-muted">{label}</span>
            <div className="flex flex-wrap gap-1">
              {options.map((opt, i) => (
                <button
                  key={opt}
                  onClick={() => setVals((p) => ({ ...p, [key]: i }))}
                  className="font-mono text-[9px] px-2 py-1 border transition-all duration-150 tracking-wide"
                  style={
                    vals[key] === i
                      ? { borderColor: "#00d4d0", color: "#00d4d0", background: "#00d4d015" }
                      : { borderColor: "#1a1a2e", color: "#6b7280" }
                  }
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Score display */}
      <AnimatePresence mode="wait">
        {displayScore !== null && verdict ? (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="border border-bg-border p-4 flex items-center gap-5"
            style={{ background: verdict.bg }}
          >
            {/* Gauge */}
            <div className="relative shrink-0" style={{ width: 72, height: 72 }}>
              <svg width={72} height={72} viewBox="0 0 72 72">
                <circle cx={36} cy={36} r={28} fill="none" stroke="#1a1a2e" strokeWidth={6} />
                <motion.circle
                  cx={36} cy={36} r={28}
                  fill="none"
                  stroke={verdict.color}
                  strokeWidth={6}
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 28}`}
                  initial={{ strokeDashoffset: 2 * Math.PI * 28 }}
                  animate={{ strokeDashoffset: 2 * Math.PI * 28 * (1 - displayScore / 100) }}
                  transition={{ duration: 0.6, ease: "easeOut" }}
                  style={{ transform: "rotate(-90deg)", transformOrigin: "36px 36px" }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-display font-black text-lg" style={{ color: verdict.color }}>
                  {displayScore}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 flex-1">
              <span className="font-mono text-xs font-bold tracking-wider" style={{ color: verdict.color }}>
                {verdict.label}
              </span>
              <p className="font-body text-[10px] text-text-secondary leading-relaxed">{verdict.advice}</p>
            </div>
          </motion.div>
        ) : (
          <motion.div key="empty" className="border border-dashed border-bg-border p-4 text-center">
            <p className="font-mono text-[9px] text-text-muted tracking-widest">
              Select all 5 criteria to score this lead
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
