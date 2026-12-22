"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useT } from "@/lib/i18n/context";

// ── Survey definition ─────────────────────────────────────────────────────────

type Option = { label: string; value: string; hint?: string };

type Step =
  | { id: string; section: string; question: string; sub?: string; type?: "single"; options: Option[] }
  | { id: string; section: string; question: string; sub?: string; type: "multi";  options: Option[]; max?: number }
  | { id: string; section: string; question: string; sub?: string; type: "text";   placeholder: string; optional?: boolean }
  | { id: string; section: string; question: string; sub?: string; type: "scale";  low: string; high: string };

const STEPS: Step[] = [
  // ── Section 1: Your Business ───────────────────────────────────────────────
  {
    id: "industry",
    section: "Your Business",
    question: "What industry does your business operate in?",
    options: [
      { label: "Retail / E-commerce",          value: "retail"        },
      { label: "Healthcare / Medical",          value: "healthcare"    },
      { label: "Finance / Banking / Insurance", value: "finance"       },
      { label: "Manufacturing / Industrial",    value: "manufacturing" },
      { label: "Logistics / Supply Chain",      value: "logistics"     },
      { label: "Technology / SaaS",             value: "tech"          },
      { label: "Real Estate / Construction",    value: "realestate"    },
      { label: "Hospitality / Food & Beverage", value: "hospitality"   },
      { label: "Education / Training",          value: "education"     },
      { label: "Other",                         value: "other"         },
    ],
  },
  {
    id: "company_stage",
    section: "Your Business",
    question: "What stage is your company at?",
    options: [
      { label: "Early stage / startup",   value: "startup",    hint: "< 2 years, building foundations" },
      { label: "Growing SME",             value: "sme",        hint: "50–200 employees, scaling fast"  },
      { label: "Established mid-market",  value: "midmarket",  hint: "200–1,000 employees"             },
      { label: "Enterprise",              value: "enterprise", hint: "1,000+ employees"                },
    ],
  },
  {
    id: "team_size",
    section: "Your Business",
    question: "How many people work in your company?",
    options: [
      { label: "1–10",    value: "micro"  },
      { label: "11–50",   value: "small"  },
      { label: "51–200",  value: "medium" },
      { label: "201–500", value: "large"  },
      { label: "500+",    value: "xlarge" },
    ],
  },

  // ── Section 2: The Challenge ───────────────────────────────────────────────
  {
    id: "primary_dept",
    section: "The Challenge",
    question: "Which department has the most pressing challenge right now?",
    options: [
      { label: "Sales & Business Development", value: "sales"      },
      { label: "Customer Support / Service",   value: "support"    },
      { label: "Marketing",                    value: "marketing"  },
      { label: "Finance & Accounting",         value: "finance"    },
      { label: "HR & Recruitment",             value: "hr"         },
      { label: "Operations / Production",      value: "operations" },
      { label: "IT & Data",                    value: "it"         },
      { label: "Executive / Strategy",         value: "executive"  },
    ],
  },
  {
    id: "primary_pain",
    section: "The Challenge",
    question: "What is the single biggest problem costing you the most right now?",
    options: [
      { label: "Losing revenue from unworked or slow leads",              value: "lost_leads"   },
      { label: "Customer churn we can't predict or prevent",              value: "churn"        },
      { label: "Manual data entry and repetitive admin work",             value: "manual_work"  },
      { label: "Quality issues and defects escaping detection",           value: "quality"      },
      { label: "No visibility — can't see what's happening in real time", value: "visibility"   },
      { label: "Inventory problems — overstock, stockouts, waste",        value: "inventory"    },
      { label: "Slow, expensive hiring and onboarding",                   value: "hiring"       },
      { label: "Support team overwhelmed with repetitive questions",      value: "support_load" },
    ],
  },
  {
    id: "pain_description",
    section: "The Challenge",
    type: "text",
    question: "Describe your problem in detail.",
    sub: "The more specific you are, the more accurate your AI recommendation will be.",
    placeholder: "e.g. Our sales reps forget to follow up with leads after the first call...",
    optional: false,
  },
  {
    id: "data_availability",
    section: "The Challenge",
    question: "How would you describe the state of your business data?",
    options: [
      { label: "Mostly in spreadsheets / paper",        value: "analog"  },
      { label: "In separate systems, not connected",     value: "siloed"  },
      { label: "Partially centralised with some gaps",   value: "partial" },
      { label: "Well-structured and accessible",         value: "good"    },
      { label: "We have a data warehouse / BI setup",    value: "mature"  },
    ],
  },

  // ── Section 3: Goals & Fit ─────────────────────────────────────────────────
  {
    id: "primary_goal",
    section: "Goals & Fit",
    question: "What's your primary goal for the next 12 months?",
    options: [
      { label: "Grow revenue significantly",               value: "grow_revenue" },
      { label: "Reduce operating costs",                   value: "cut_costs"    },
      { label: "Scale without proportional headcount",     value: "scale"        },
      { label: "Improve customer experience and retention",value: "cx"           },
      { label: "Gain real-time insight for decisions",     value: "insight"      },
      { label: "Meet compliance or quality requirements",  value: "compliance"   },
    ],
  },
  {
    id: "timeline",
    section: "Goals & Fit",
    question: "When do you need this solution running?",
    options: [
      { label: "As soon as possible — it's urgent", value: "asap"      },
      { label: "Within the next 3 months",          value: "3months"   },
      { label: "3–6 months from now",               value: "6months"   },
      { label: "6–12 months — planning ahead",      value: "12months"  },
      { label: "Just exploring right now",          value: "exploring" },
    ],
  },
  {
    id: "tech_readiness",
    section: "Goals & Fit",
    question: "How tech-savvy is your team?",
    options: [
      { label: "Not very — we need a simple, managed solution", value: "low"    },
      { label: "Moderate — some technical staff on the team",   value: "medium" },
      { label: "High — we have an in-house dev or IT team",     value: "high"   },
      { label: "Very high — we have engineers who can co-build",value: "expert" },
    ],
  },

  // ── Section 4: Final Details ───────────────────────────────────────────────
  {
    id: "anything_else",
    section: "Final Details",
    type: "text",
    question: "Anything else we should know?",
    sub: "Constraints, integrations needed, budget range, a deadline, or a vision for the outcome.",
    placeholder: "e.g. We need it to integrate with our WhatsApp Business account...",
    optional: true,
  },
];

const SECTIONS = STEPS.map((s) => s.section).filter(
  (sec, idx, arr) => arr.indexOf(sec) === idx
);

const SECTION_T_KEYS: Record<string, string> = {
  "Your Business": "companyContext",
  "The Challenge": "theChallenge",
  "Goals & Fit":   "goalsSuccess",
  "Final Details": "finalDetails",
};

// ── Scale input ───────────────────────────────────────────────────────────────

function ScaleInput({
  low, high, value, onChange,
}: {
  low: string; high: string; value: number; onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <button
            key={n}
            onClick={() => onChange(n)}
            className="w-9 h-9 font-mono text-xs border transition-all duration-150 shrink-0"
            style={
              value === n
                ? { borderColor: "#00d4d0", color: "#00d4d0", background: "#00d4d010" }
                : { borderColor: "#1a1a2e", color: "#6b7280" }
            }
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between font-mono text-[9px] text-text-muted tracking-widest uppercase">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

interface Recommendation {
  solution_slug:   string;
  title:           string;
  reason:          string;
  relevance_score: number;
  priority:        "high" | "medium" | "low";
}

export default function DiscoverPage() {
  const t = useT();
  const [step, setStep]       = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | string[] | number>>({});
  const [textVal, setTextVal] = useState("");
  const [scaleVal, setScaleVal] = useState(5);
  const [multiSel, setMultiSel] = useState<string[]>([]);
  const [done, setDone]       = useState(false);
  const [recs, setRecs]       = useState<Recommendation[]>([]);
  const [recsError, setRecsError] = useState(false);
  const [recsLoading, setRecsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const current = STEPS[step];
  const total   = STEPS.length;
  const pct     = Math.round((step / total) * 100);

  const currentSection    = current.section;
  const sectionIdx        = SECTIONS.indexOf(currentSection);
  const stepsInSection    = STEPS.filter((s) => s.section === currentSection);
  const stepInSection     = stepsInSection.indexOf(current as typeof STEPS[number]) + 1;

  function tQ(id: string, field: string): string {
    return t(`discover.questions.${id}.${field}`);
  }

  function tOpt(id: string, value: string, field?: string): string {
    return t(`discover.questions.${id}.options.${value}${field ? `.${field}` : ""}`);
  }

  function tSection(sectionName: string): string {
    const key = SECTION_T_KEYS[sectionName];
    return key ? t(`discover.sections.${key}`) : sectionName;
  }

  function advance(answer: string | string[] | number) {
    const next = { ...answers, [current.id]: answer };
    setAnswers(next);
    setTextVal("");
    setScaleVal(5);
    setMultiSel([]);

    if (step < total - 1) {
      setStep(step + 1);
    } else {
      setDone(true);
      const finalAnswers = next;
      setRecsLoading(true);
      setRecsError(false);
      fetch("/api/discover", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          company_stage:     finalAnswers.company_stage     ?? "",
          industry:          finalAnswers.industry          ?? "",
          team_size:         finalAnswers.team_size         ?? "",
          primary_pain:      finalAnswers.primary_pain      ?? "",
          primary_dept:      finalAnswers.primary_dept      ?? "",
          data_availability: finalAnswers.data_availability ?? "",
          pain_description:  finalAnswers.pain_description  ?? "",
          primary_goal:      finalAnswers.primary_goal      ?? "",
          timeline:          finalAnswers.timeline          ?? "",
          tech_readiness:    finalAnswers.tech_readiness    ?? "",
          anything_else:     finalAnswers.anything_else     ?? "",
        }),
      })
        .then(async (r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json() as Promise<{ recommendations?: Recommendation[]; session_id?: string | null }>;
        })
        .then((d) => {
          setRecs(d.recommendations ?? []);
          if (d.session_id) setSessionId(d.session_id);
        })
        .catch(() => setRecsError(true))
        .finally(() => setRecsLoading(false));
    }
  }

  function toggleMulti(value: string) {
    const max = (current as Extract<Step, { type: "multi" }>).max ?? 999;
    setMultiSel((prev) =>
      prev.includes(value)
        ? prev.filter((v) => v !== value)
        : prev.length < max
        ? [...prev, value]
        : prev
    );
  }

  function goBack() {
    if (step === 0) return;
    setStep(step - 1);
    setTextVal("");
    setScaleVal(5);
    setMultiSel([]);
  }

  function sendFeedback(slug: string, action: "view_solution" | "book_demo", rankIdx: number) {
    if (!sessionId) return;
    const finalAnswers = answers;
    fetch("/api/discover/feedback", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id:    sessionId,
        solution_slug: slug,
        action,
        rank_position: rankIdx + 1,
        industry:      finalAnswers.industry      ?? "",
        primary_pain:  finalAnswers.primary_pain  ?? "",
        company_stage: finalAnswers.company_stage ?? "",
      }),
    }).catch(() => { /* fire-and-forget */ });
  }

  // ── Done state ─────────────────────────────────────────────────────────────
  if (done) {
    const priorityColor = (p: string) =>
      p === "high" ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/10" :
      p === "medium"? "text-amber-400  border-amber-400/30  bg-amber-400/10"  :
                      "text-text-muted border-bg-border";

    return (
      <>
        <Navbar />
        <main className="pt-24 min-h-screen px-6 pb-24">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl mx-auto flex flex-col gap-10"
          >
            {/* Header */}
            <div className="flex flex-col gap-3">
              <div className="font-mono text-4xl text-cyan-primary">✓</div>
              <BracketLabel variant="cyan">{t("discover.done.badge")}</BracketLabel>
              <h1 className="font-display text-3xl font-black text-text-primary leading-tight">
                {t("discover.done.headline")}
              </h1>
              <p className="font-body text-sm text-text-secondary leading-relaxed">
                {t("discover.done.sub")}
              </p>
            </div>

            {/* Recommendations */}
            {recsLoading ? (
              <div className="flex flex-col gap-3">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-28 border border-bg-border bg-bg-card animate-pulse" />
                ))}
                <p className="font-mono text-[10px] text-text-muted text-center tracking-widest">
                  {t("discover.done.analysing")}
                </p>
              </div>
            ) : recsError ? (
              <div className="flex flex-col items-center gap-4 py-8">
                <p className="font-body text-sm text-text-secondary">{t("discover.loadError")}</p>
                <button
                  type="button"
                  className="font-mono text-xs tracking-widest uppercase border border-bg-border px-4 py-2"
                  onClick={() => setDone(false)}
                >
                  {t("discover.retry")}
                </button>
              </div>
            ) : recs.length > 0 ? (
              <div className="flex flex-col gap-3">
                {recs.map((rec, i) => (
                  <motion.div
                    key={rec.solution_slug}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.07, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col gap-3 p-5 border border-bg-border bg-bg-card hover:border-cyan-primary/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[10px] text-text-muted w-5 tabular-nums">{i + 1}.</span>
                        <span className="font-display text-base font-black text-text-primary">{rec.title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`font-mono text-[9px] px-2 py-0.5 border tracking-widest uppercase ${priorityColor(rec.priority)}`}>
                          {rec.priority === "high" ? t("discover.priority.high") : rec.priority === "medium" ? t("discover.priority.medium") : t("discover.priority.low")}
                        </span>
                        <span className="font-mono text-[10px] text-text-muted tabular-nums">
                          {Math.round(rec.relevance_score * 100)}%
                        </span>
                      </div>
                    </div>
                    <p className="font-body text-sm text-text-secondary leading-relaxed pl-8">
                      {rec.reason}
                    </p>
                    <div className="pl-8">
                      <Link
                        href={`/solutions/${rec.solution_slug}`}
                        onClick={() => sendFeedback(rec.solution_slug, "view_solution", i)}
                      >
                        <span className="font-mono text-[10px] text-cyan-primary hover:text-cyan-primary/80 tracking-widest uppercase transition-colors">
                          {t("discover.done.viewSolution")}
                        </span>
                      </Link>
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className="p-6 border border-bg-border bg-bg-card flex flex-col gap-3">
                <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
                  {total} {t("discover.done.questionsAnswered")} · {SECTIONS.length} {t("discover.done.sectionsCovered")}
                </span>
                <div className="h-px w-full bg-cyan-primary/30" />
                <p className="font-body text-xs text-text-secondary">
                  {t("discover.done.bodyText")}
                </p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                href="/book-demo"
                onClick={() => recs[0] && sendFeedback(recs[0].solution_slug, "book_demo", 0)}
              >
                <Button variant="filled" size="md">{t("discover.done.bookCall")}</Button>
              </Link>
              <Link href="/solutions">
                <Button variant="outlined" size="md">{t("discover.done.browseSolutions")}</Button>
              </Link>
            </div>
          </motion.div>
        </main>
        <Footer />
      </>
    );
  }

  // ── Survey ─────────────────────────────────────────────────────────────────
  return (
    <>
      <Navbar />
      <main className="pt-24 min-h-screen">

        {/* Top progress bar */}
        <div className="fixed top-0 left-0 right-0 z-[99] h-0.5 bg-bg-border">
          <motion.div
            className="h-full bg-cyan-primary"
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-16 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8 lg:gap-16">

          {/* ── Left sidebar — sections ────────────────────────────────────── */}
          <aside className="hidden lg:flex flex-col gap-2 pt-2">
            <div className="mb-4">
              <BracketLabel variant="cyan">{t("discover.badge")}</BracketLabel>
            </div>
            {SECTIONS.map((section, idx) => {
              const isActive   = section === currentSection;
              const isDone     = idx < sectionIdx;
              return (
                <div
                  key={section}
                  className="flex items-start gap-3 py-3 border-l-2 pl-4 transition-all duration-300"
                  style={{
                    borderColor: isDone ? "#00d4d0" : isActive ? "#00d4d0" : "#1a1a2e",
                    opacity: isDone || isActive ? 1 : 0.35,
                  }}
                >
                  <div
                    className="mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0"
                    style={{
                      borderColor: isDone || isActive ? "#00d4d0" : "#1a1a2e",
                      background: isDone ? "#00d4d0" : "transparent",
                    }}
                  >
                    {isDone && (
                      <span className="text-[8px] text-bg-base font-black">✓</span>
                    )}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span
                      className="font-mono text-[10px] tracking-widest uppercase"
                      style={{ color: isActive ? "#00d4d0" : isDone ? "#00d4d0" : "#6b7280" }}
                    >
                      {tSection(section)}
                    </span>
                    {isActive && (
                      <span className="font-mono text-[9px] text-text-muted">
                        {stepInSection} / {stepsInSection.length}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="mt-auto pt-8 flex flex-col gap-2 border-t border-bg-border">
              <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
                {t("discover.progress")}
              </span>
              <span className="font-mono text-lg font-black text-cyan-primary tabular-nums">
                {step + 1} / {total}
              </span>
              <span className="font-mono text-[9px] text-text-muted">
                ~{Math.ceil((total - step) * 0.5)} {t("discover.progressRemaining")}
              </span>
            </div>
          </aside>

          {/* ── Main question area ────────────────────────────────────────── */}
          <div className="flex flex-col gap-10 max-w-2xl">

            {/* Mobile progress */}
            <div className="lg:hidden flex items-center justify-between font-mono text-[10px] text-text-muted tracking-widest uppercase">
              <span>{tSection(currentSection)}</span>
              <span>{step + 1} / {total}</span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -32 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col gap-8"
              >
                {/* Question header */}
                <div className="flex flex-col gap-3">
                  <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
                    {t("discover.questionLabel")} {step + 1}
                  </span>
                  <h2 className="font-display text-[clamp(1.3rem,2.5vw,1.9rem)] font-black text-text-primary leading-snug">
                    {tQ(current.id, "question")}
                  </h2>
                  {current.sub && (
                    <p className="font-body text-sm text-text-secondary leading-relaxed">
                      {tQ(current.id, "sub")}
                    </p>
                  )}
                </div>

                {/* ── Single choice ──────────────────────────────────────── */}
                {(!current.type || current.type === "single") && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(current as Extract<Step, { type?: "single" }>).options.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => advance(opt.value)}
                        className="group text-left px-5 py-4 border border-bg-border hover:border-cyan-primary/50 hover:bg-bg-card transition-all duration-200"
                      >
                        <span className="font-body text-sm text-text-secondary group-hover:text-text-primary block leading-snug transition-colors">
                          {tOpt(current.id, opt.value, "label") !== `discover.questions.${current.id}.options.${opt.value}.label`
                            ? tOpt(current.id, opt.value, "label")
                            : tOpt(current.id, opt.value) !== `discover.questions.${current.id}.options.${opt.value}`
                            ? tOpt(current.id, opt.value)
                            : opt.label}
                        </span>
                        {opt.hint && (
                          <span className="font-mono text-[9px] text-text-muted mt-1 block">
                            {tOpt(current.id, opt.value, "hint") !== `discover.questions.${current.id}.options.${opt.value}.hint`
                              ? tOpt(current.id, opt.value, "hint")
                              : opt.hint}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                {/* ── Multi choice ───────────────────────────────────────── */}
                {current.type === "multi" && (
                  <div className="flex flex-col gap-4">
                    <p className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
                      {t("discover.selectUpTo")} {(current as Extract<Step, { type: "multi" }>).max ?? "all that apply"}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(current as Extract<Step, { type: "multi" }>).options.map((opt) => {
                        const selected = multiSel.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            onClick={() => toggleMulti(opt.value)}
                            className="text-left px-5 py-4 border transition-all duration-200"
                            style={
                              selected
                                ? { borderColor: "#00d4d0", background: "#00d4d010", color: "#00d4d0" }
                                : { borderColor: "#1a1a2e", color: "#9ca3af" }
                            }
                          >
                            <span className="font-body text-sm leading-snug block">
                              {tOpt(current.id, opt.value, "label") !== `discover.questions.${current.id}.options.${opt.value}.label`
                                ? tOpt(current.id, opt.value, "label")
                                : tOpt(current.id, opt.value) !== `discover.questions.${current.id}.options.${opt.value}`
                                ? tOpt(current.id, opt.value)
                                : opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex justify-end">
                      <Button
                        variant="filled"
                        size="sm"
                        onClick={() => advance(multiSel)}
                        disabled={multiSel.length === 0}
                      >
                        {t("discover.continue")}
                      </Button>
                    </div>
                  </div>
                )}

                {/* ── Text input ─────────────────────────────────────────── */}
                {current.type === "text" && (
                  <div className="flex flex-col gap-4">
                    <textarea
                      value={textVal}
                      onChange={(e) => setTextVal(e.target.value.slice(0, 600))}
                      placeholder={tQ(current.id, "placeholder")}
                      rows={5}
                      className="w-full bg-bg-card border border-bg-border focus:border-cyan-primary/50 outline-none resize-none px-5 py-4 font-body text-sm text-text-primary placeholder:text-text-muted leading-relaxed transition-colors duration-200"
                    />
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9px] text-text-muted tabular-nums">{textVal.length} / 600</span>
                      <div className="flex gap-3">
                        {(current as Extract<Step, { type: "text" }>).optional && (
                          <button
                            onClick={() => advance("(skipped)")}
                            className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors"
                          >
                            {t("discover.skip")}
                          </button>
                        )}
                        <Button
                          variant="filled"
                          size="sm"
                          onClick={() => advance(textVal.trim() || "(skipped)")}
                          disabled={!(current as Extract<Step, { type: "text" }>).optional && !textVal.trim()}
                        >
                          {step === total - 1 ? t("discover.complete") : t("discover.continue")}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── Scale input ────────────────────────────────────────── */}
                {current.type === "scale" && (
                  <div className="flex flex-col gap-6">
                    <ScaleInput
                      low={tQ(current.id, "low")}
                      high={tQ(current.id, "high")}
                      value={scaleVal}
                      onChange={setScaleVal}
                    />
                    <div className="flex justify-end">
                      <Button variant="filled" size="sm" onClick={() => advance(scaleVal)}>
                        {t("discover.continue")}
                      </Button>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Back button */}
            {step > 0 && (
              <button
                onClick={goBack}
                className="self-start font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors"
              >
                {t("discover.back")}
              </button>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
