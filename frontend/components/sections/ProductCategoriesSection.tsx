"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";
import { useT } from "@/lib/i18n";

const ADVANCE_MS = 7000;

function Appear({ children, delay = 0, className = "", style }: { children: React.ReactNode; delay?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: "easeOut" }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

type TFn = (key: string) => string;
type DemoT = { step: number; t: TFn };

function CRMDemo({ step, t }: DemoT) {
  const accent = "#00d4d0";
  const email  = t("productCategories.demos.crm.emailText");
  const [emailLen, setEmailLen] = useState(0);

  useEffect(() => {
    if (step < 3) { setEmailLen(0); return; }
    let i = 0;
    const id = setInterval(() => {
      i += 2;
      setEmailLen(Math.min(i, email.length));
      if (i >= email.length) clearInterval(id);
    }, 22);
    return () => clearInterval(id);
  }, [step, email]);

  return (
    <div className="flex flex-col gap-3 h-full">
      {step >= 1 && (
        <Appear className="flex items-center gap-3">
          <div
            className="size-10 flex items-center justify-center text-white text-sm font-bold shrink-0"
            style={{ background: `linear-gradient(135deg, ${accent}99, ${accent}33)`, border: `1px solid ${accent}40` }}
          >
            SK
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-text-primary">Sarah Kim</div>
            <div className="text-xs text-text-muted">Acme Corp · {t("productCategories.demos.crm.role")}</div>
          </div>
          <span
            className="text-[10px] px-2 py-0.5 font-mono tracking-wide shrink-0"
            style={{ color: accent, background: `${accent}15`, border: `1px solid ${accent}30` }}
          >
            PROPOSAL
          </span>
        </Appear>
      )}
      {step >= 1 && (
        <Appear delay={0.1} className="grid grid-cols-3 gap-2">
          {[
            { label: t("productCategories.demos.crm.dealValue"), value: "$24,000" },
            { label: t("productCategories.demos.crm.winProb"),   value: "68%"     },
            { label: t("productCategories.demos.crm.lastTouch"), value: "5d ago"  },
          ].map(({ label, value }) => (
            <div key={label} className="bg-bg-surface border border-bg-border p-2 flex flex-col gap-0.5">
              <div className="text-[10px] text-text-muted">{label}</div>
              <div className="text-sm font-bold text-text-primary">{value}</div>
            </div>
          ))}
        </Appear>
      )}
      {step >= 2 && (
        <Appear delay={0} className="flex flex-col gap-1.5">
          <div className="text-[10px] text-text-muted uppercase tracking-widest font-mono mb-0.5">{t("productCategories.demos.crm.recentActivity")}</div>
          {[
            { dot: "#60a5fa", time: "5d ago", text: t("productCategories.demos.crm.emailOpened") },
            { dot: "#34d399", time: "8d ago", text: t("productCategories.demos.crm.demoCall")    },
          ].map(({ dot, time, text }) => (
            <div key={time} className="flex items-center gap-2.5 text-xs">
              <div className="size-1.5 rounded-full shrink-0" style={{ background: dot }} />
              <span className="text-text-muted w-10 shrink-0">{time}</span>
              <span className="text-text-secondary">{text}</span>
            </div>
          ))}
        </Appear>
      )}
      {step >= 3 && (
        <Appear className="border p-3 flex gap-2.5 flex-1" style={{ borderColor: `${accent}40`, background: `${accent}08` }}>
          <span className="text-base shrink-0 mt-0.5" style={{ color: accent }}>✦</span>
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-widest font-mono" style={{ color: accent }}>
              {t("productCategories.demos.crm.aiDraft")}
            </div>
            <div className="text-xs text-text-secondary leading-relaxed">
              {email.slice(0, emailLen)}
              {emailLen < email.length && (
                <span className="animate-pulse" style={{ color: accent }}>▌</span>
              )}
            </div>
          </div>
        </Appear>
      )}
    </div>
  );
}

function AgentsDemo({ step, t }: DemoT) {
  const accent = "#a855f7";
  const [bar, setBar] = useState(0);

  useEffect(() => {
    if (step < 2) { setBar(0); return; }
    const target = step >= 3 ? 100 : 78;
    let v = 0;
    const id = setInterval(() => {
      v = Math.min(v + 2, target);
      setBar(v);
      if (v >= target) clearInterval(id);
    }, 18);
    return () => clearInterval(id);
  }, [step]);

  return (
    <div className="flex flex-col gap-3 h-full">
      {step >= 1 && (
        <Appear className="flex items-center gap-3">
          <div
            className="size-9 flex items-center justify-center text-lg shrink-0"
            style={{ background: `${accent}20`, border: `1px solid ${accent}40` }}
          >
            ⬡
          </div>
          <div className="flex-1">
            <div className="text-sm font-semibold text-text-primary">{t("productCategories.demos.agents.agentName")}</div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="size-1.5 rounded-full bg-green-400 animate-pulse" />
              <span className="text-xs text-green-400">{t("productCategories.demos.agents.active")} · 3 {t("productCategories.demos.agents.tasksQueued")}</span>
            </div>
          </div>
        </Appear>
      )}
      {step >= 1 && (
        <Appear delay={0.15} className="border border-bg-border bg-bg-surface p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-primary">{t("productCategories.demos.agents.taskTitle")}</span>
            <span
              className="text-[10px] px-1.5 py-0.5 font-mono"
              style={{ color: accent, background: `${accent}15`, border: `1px solid ${accent}30` }}
            >
              {t("productCategories.demos.agents.running")}
            </span>
          </div>
          {step >= 2 && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-text-muted">
                <span>{t("productCategories.demos.agents.researching")}</span>
                <span style={{ color: accent }}>{bar}%</span>
              </div>
              <div className="h-1 bg-bg-border overflow-hidden">
                <motion.div
                  className="h-full"
                  style={{ width: `${bar}%`, background: accent }}
                  transition={{ duration: 0.1 }}
                />
              </div>
            </div>
          )}
        </Appear>
      )}
      {step >= 3 && (
        <Appear className="flex flex-col gap-1.5 flex-1">
          <div className="text-[10px] text-text-muted uppercase tracking-widest font-mono mb-0.5">{t("productCategories.demos.agents.findings")}</div>
          {[
            { label: t("productCategories.demos.agents.budget"),        value: "$80K — confirmed" },
            { label: t("productCategories.demos.agents.timeline"),      value: "Q3 2024"          },
            { label: t("productCategories.demos.agents.decisionMaker"), value: "CEO — James T."   },
            { label: t("productCategories.demos.agents.intentScore"),   value: "91 / 100"         },
          ].map(({ label, value }) => (
            <div key={label} className="flex items-center gap-2 text-xs">
              <span className="text-green-400 shrink-0">✓</span>
              <span className="text-text-muted w-28 shrink-0">{label}</span>
              <span className="text-text-secondary">{value}</span>
            </div>
          ))}
        </Appear>
      )}
    </div>
  );
}

function AutomationsDemo({ step, t }: DemoT) {
  const accent = "#34d399";
  const FLOW = [
    { label: t("productCategories.demos.automations.items.0"), icon: "⚡", activeAt: 1, doneAt: 1 },
    { label: t("productCategories.demos.automations.items.1"), icon: "📄", activeAt: 1, doneAt: 2 },
    { label: t("productCategories.demos.automations.items.2"), icon: "📦", activeAt: 2, doneAt: 3 },
    { label: t("productCategories.demos.automations.items.3"), icon: "✉",  activeAt: 3, doneAt: 3 },
    { label: t("productCategories.demos.automations.items.4"), icon: "🗂",  activeAt: 3, doneAt: 3 },
  ];

  return (
    <div className="flex flex-col gap-3 h-full">
      {step >= 1 && (
        <Appear className="border border-bg-border bg-bg-surface p-3 flex items-center gap-3">
          <span style={{ color: accent }} className="text-base">⚡</span>
          <div className="flex-1">
            <div className="text-xs font-semibold text-text-primary">Order #ORD-4492 · $1,240</div>
            <div className="text-[10px] text-text-muted mt-0.5">TechStart LLC · 3 {t("productCategories.demos.automations.items3")}</div>
          </div>
          <span
            className="text-[10px] font-mono px-1.5 py-0.5"
            style={{ color: accent, background: `${accent}15`, border: `1px solid ${accent}30` }}
          >
            {t("productCategories.demos.automations.triggered")}
          </span>
        </Appear>
      )}
      {step >= 1 && (
        <Appear delay={0.1} className="flex flex-col gap-1 flex-1">
          {FLOW.slice(1).map(({ label, activeAt, doneAt }) => {
            const done   = step >= doneAt;
            const active = step >= activeAt && !done;
            return (
              <div key={label} className="flex items-center gap-2.5">
                <div
                  className="size-5 flex items-center justify-center shrink-0 text-[10px]"
                  style={{
                    background: done ? `${accent}20` : active ? `${accent}10` : "transparent",
                    border: `1px solid ${done ? `${accent}60` : active ? `${accent}40` : "#ffffff15"}`,
                    color: done ? accent : active ? `${accent}cc` : "#ffffff30",
                  }}
                >
                  {done ? "✓" : active ? "●" : "○"}
                </div>
                <span
                  className="text-xs flex-1"
                  style={{ color: done ? "#e2e8f0" : active ? "#94a3b8" : "#475569" }}
                >
                  {label}
                </span>
                {done && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[10px] text-text-muted">
                    ✓
                  </motion.span>
                )}
              </div>
            );
          })}
        </Appear>
      )}
      {step >= 3 && (
        <Appear
          className="border p-2.5 flex items-center justify-between"
          style={{ borderColor: `${accent}40`, background: `${accent}08` }}
        >
          <span className="text-xs" style={{ color: accent }}>{t("productCategories.demos.automations.allCompleted")}</span>
          <span className="text-[10px] text-text-muted font-mono">1.2 s {t("productCategories.demos.automations.elapsed")}</span>
        </Appear>
      )}
    </div>
  );
}

function VisionDemo({ step, t }: DemoT) {
  const accent = "#60a5fa";

  return (
    <div className="flex flex-col gap-3 h-full">
      {step >= 1 && (
        <Appear className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-[10px] text-text-muted font-mono">
            <span>{t("productCategories.demos.vision.lineCamera")}</span>
            <span className="flex items-center gap-1">
              <span className="size-1.5 rounded-full bg-green-400 animate-pulse" />
              {t("productCategories.demos.vision.live")}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="relative aspect-video border border-bg-border overflow-hidden"
                style={{ background: "linear-gradient(145deg, #1a2332 0%, #0f1823 100%)" }}
              >
                <div
                  className="absolute inset-0 opacity-30"
                  style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(96,165,250,0.06) 3px, rgba(96,165,250,0.06) 4px)" }}
                />
                <div className="absolute inset-2 opacity-20">
                  <div className="h-full w-full border border-white/10" />
                </div>
                {i === 1 && step >= 3 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                    className="absolute inset-2 border-2"
                    style={{ borderColor: "#facc15" }}
                  >
                    <span className="absolute -top-4 left-0 text-[8px] px-1 font-mono" style={{ color: "#facc15", background: "#0f1823" }}>
                      98%
                    </span>
                  </motion.div>
                )}
                {step === 2 && (
                  <motion.div
                    className="absolute inset-x-0 h-px opacity-60"
                    style={{ background: accent }}
                    animate={{ top: ["0%", "100%", "0%"] }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
                  />
                )}
                <div className="absolute bottom-0.5 left-0 right-0 text-center text-[8px] text-text-muted font-mono">F{i + 1}</div>
              </div>
            ))}
          </div>
        </Appear>
      )}
      {step >= 2 && step < 3 && (
        <Appear>
          <div className="text-xs flex items-center gap-2" style={{ color: accent }}>
            <span className="animate-spin text-base">◌</span>
            {t("productCategories.demos.vision.running")}
          </div>
        </Appear>
      )}
      {step >= 3 && (
        <Appear
          className="border p-3 flex flex-col gap-2 flex-1"
          style={{ borderColor: "#facc1540", background: "#facc1508" }}
        >
          <div className="flex items-center gap-2">
            <span className="text-yellow-400 text-sm">⚠</span>
            <span className="text-sm font-semibold text-yellow-400">{t("productCategories.demos.vision.defectDetected")}</span>
            <span className="ml-auto text-[10px] text-text-muted font-mono">{t("productCategories.demos.vision.confidence")} 98%</span>
          </div>
          <div className="text-xs text-text-muted">
            {t("productCategories.demos.vision.type")} <span className="text-text-secondary">{t("productCategories.demos.vision.scratchType")}</span> · {t("productCategories.demos.vision.zone")} <span className="text-text-secondary">{t("productCategories.demos.vision.topLeft")}</span>
          </div>
          <div className="flex gap-3 text-xs text-text-muted mt-0.5">
            <span>{t("productCategories.demos.vision.linePaused")} <span className="text-green-400">{t("productCategories.demos.vision.auto")}</span></span>
            <span>{t("productCategories.demos.vision.qcAlert")} <span className="text-green-400">{t("productCategories.demos.vision.sent")}</span></span>
          </div>
        </Appear>
      )}
    </div>
  );
}

function ERPDemo({ step, t }: DemoT) {
  const accent = "#fb923c";
  const chain = [
    { label: t("productCategories.demos.erp.department"), doneAt: 1 },
    { label: "CFO",                                        doneAt: 3 },
    { label: t("productCategories.demos.erp.department"), doneAt: 4 },
    { label: "Vendor",                                     doneAt: 4 },
  ];

  return (
    <div className="flex flex-col gap-3 h-full">
      {step >= 1 && (
        <Appear className="border border-bg-border bg-bg-surface p-3 flex items-start gap-3">
          <div
            className="size-8 flex items-center justify-center text-sm shrink-0"
            style={{ background: `${accent}20`, border: `1px solid ${accent}40`, color: accent }}
          >
            ◐
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-text-primary">{t("productCategories.demos.erp.requestTitle")}</div>
            <div className="text-xs text-text-muted mt-0.5">{t("productCategories.demos.erp.department")} · {t("productCategories.demos.erp.budget")} $18,400</div>
          </div>
          <span
            className="text-[10px] font-mono px-1.5 py-0.5 shrink-0"
            style={{ color: accent, background: `${accent}15`, border: `1px solid ${accent}30` }}
          >
            {t("productCategories.demos.erp.pending")}
          </span>
        </Appear>
      )}
      {step >= 2 && (
        <Appear delay={0} className="flex flex-col gap-2">
          <div className="text-[10px] text-text-muted uppercase tracking-widest font-mono">{t("productCategories.demos.erp.approvalChain")}</div>
          <div className="flex items-center gap-1.5">
            {chain.map(({ label, doneAt }, i) => {
              const done   = step >= doneAt;
              const active = step === doneAt - 1;
              return (
                <div key={i} className="flex items-center gap-1.5 flex-1">
                  <div className="flex flex-col items-center gap-1 flex-1">
                    <div
                      className="size-7 flex items-center justify-center text-[10px] w-full"
                      style={{
                        background: done ? `${accent}25` : active ? `${accent}12` : "transparent",
                        border: `1px solid ${done ? `${accent}70` : active ? `${accent}40` : "#ffffff15"}`,
                        color: done ? accent : active ? `${accent}aa` : "#475569",
                      }}
                    >
                      {done ? "✓" : active ? "●" : "○"}
                    </div>
                    <span className="text-[9px] text-text-muted text-center">{label}</span>
                  </div>
                  {i < chain.length - 1 && (
                    <div
                      className="h-px w-3 shrink-0 mb-3"
                      style={{ background: step > doneAt - 1 ? `${accent}60` : "#ffffff15" }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </Appear>
      )}
      {step >= 3 && (
        <Appear
          className="border p-3 flex flex-col gap-2 flex-1"
          style={{ borderColor: `${accent}40`, background: `${accent}08` }}
        >
          <div className="text-sm font-semibold" style={{ color: accent }}>{t("productCategories.demos.erp.poIssued")}</div>
          <div className="grid grid-cols-2 gap-y-1 text-xs text-text-muted">
            <span>{t("productCategories.demos.erp.vendorNotified")} <span className="text-green-400">✓</span></span>
            <span>{t("productCategories.demos.erp.invoiceDrafted")} <span className="text-green-400">✓</span></span>
            <span>{t("productCategories.demos.erp.stockPreAllocated")} <span className="text-green-400">✓</span></span>
            <span>{t("productCategories.demos.erp.eta")} <span className="text-text-secondary">7 {t("productCategories.demos.erp.businessDays")}</span></span>
          </div>
        </Appear>
      )}
    </div>
  );
}

function AnalyticsDemo({ step, t }: DemoT) {
  const accent  = "#f472b6";
  const months  = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar", "Apr"];
  const values  = [68, 74, 82, 76, 80, 46, 61];
  const [bars, setBars] = useState(values.map(() => 0));

  useEffect(() => {
    if (step < 2) { setBars(values.map(() => 0)); return; }
    const id = setInterval(() => {
      setBars((prev) => prev.map((v, i) => Math.min(v + 4, values[i])));
    }, 20);
    return () => clearInterval(id);
  }, [step]);

  return (
    <div className="flex flex-col gap-3 h-full">
      {step >= 1 && (
        <Appear className="grid grid-cols-3 gap-2">
          {[
            { label: t("productCategories.demos.analytics.revenue"),  value: "$84.2K", delta: "−18%" },
            { label: t("productCategories.demos.analytics.orders"),   value: "1,240",  delta: "−22%" },
            { label: t("productCategories.demos.analytics.visitors"), value: "18.4K",  delta: "−41%" },
          ].map(({ label, value, delta }) => (
            <div key={label} className="bg-bg-surface border border-bg-border p-2">
              <div className="text-[10px] text-text-muted">{label}</div>
              <div className="text-sm font-bold text-text-primary mt-0.5">{value}</div>
              <div className="text-[10px] mt-0.5 text-red-400">{delta} {t("productCategories.demos.analytics.vsLastMonth")}</div>
            </div>
          ))}
        </Appear>
      )}
      {step >= 2 && (
        <Appear className="flex flex-col gap-1.5">
          <div className="text-[10px] text-text-muted font-mono">{t("productCategories.demos.analytics.revenueByMonth")}</div>
          <div className="flex items-end gap-1.5 h-16">
            {bars.map((h, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <div
                  className="w-full"
                  style={{
                    height: `${(h / 90) * 52}px`,
                    background: i === 5 ? "rgba(248,113,113,0.65)" : i === 6 ? `${accent}55` : `${accent}40`,
                    transition: "height 0.05s linear",
                  }}
                />
                <span className="text-[8px] text-text-muted font-mono">{months[i]}</span>
              </div>
            ))}
          </div>
        </Appear>
      )}
      {step >= 3 && (
        <Appear
          className="border p-3 flex gap-2.5 flex-1"
          style={{ borderColor: `${accent}40`, background: `${accent}08` }}
        >
          <span className="text-base shrink-0" style={{ color: accent }}>✦</span>
          <div className="flex flex-col gap-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-widest font-mono" style={{ color: accent }}>
              {t("productCategories.demos.analytics.rootCauseFound")}
            </div>
            <div className="text-xs text-text-secondary leading-relaxed">
              {t("productCategories.demos.analytics.insight")}
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: `${accent}cc` }}>
              {t("productCategories.demos.analytics.fix")}
            </div>
          </div>
        </Appear>
      )}
    </div>
  );
}

const CATEGORY_KEYS = ["crm", "agents", "automations", "vision", "erp", "analytics"] as const;
type CategoryKey = typeof CATEGORY_KEYS[number];

const CATEGORY_META: Record<CategoryKey, { icon: string; accent: string; catKey: string }> = {
  crm:         { icon: "◈", accent: "#00d4d0", catKey: "crm"             },
  agents:      { icon: "◉", accent: "#a855f7", catKey: "ai_agents"       },
  automations: { icon: "◎", accent: "#34d399", catKey: "automations"     },
  vision:      { icon: "◑", accent: "#60a5fa", catKey: "computer_vision" },
  erp:         { icon: "◐", accent: "#fb923c", catKey: "erp"             },
  analytics:   { icon: "◌", accent: "#f472b6", catKey: "analytics"       },
};

const DEMOS: React.ComponentType<DemoT>[] = [CRMDemo, AgentsDemo, AutomationsDemo, VisionDemo, ERPDemo, AnalyticsDemo];

export function ProductCategoriesSection({ counts }: { counts: Record<string, number> | null }) {
  const t = useT();
  const [activeIdx, setActiveIdx] = useState(0);
  const [step, setStep]           = useState(0);
  const [progress, setProgress]   = useState(0);
  const sectionRef                = useRef<HTMLDivElement>(null);
  const isInView                  = useInView(sectionRef, { amount: 0.3 });

  const goTo = useCallback((idx: number) => {
    setActiveIdx(idx);
    setProgress(0);
    setStep(0);
  }, []);

  useEffect(() => {
    if (!isInView) return;
    setStep(0);
    const t1 = setTimeout(() => setStep(1), 600);
    const t2 = setTimeout(() => setStep(2), 2000);
    const t3 = setTimeout(() => setStep(3), 3800);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [activeIdx, isInView]);

  useEffect(() => {
    if (!isInView) return;
    setProgress(0);
    const start = Date.now();
    const id = setInterval(() => {
      const pct = Math.min(((Date.now() - start) / ADVANCE_MS) * 100, 100);
      setProgress(pct);
      if (pct >= 100) setActiveIdx((i) => (i + 1) % CATEGORY_KEYS.length);
    }, 50);
    return () => clearInterval(id);
  }, [activeIdx, isInView]);

  const DemoComponent = DEMOS[activeIdx];
  const key            = CATEGORY_KEYS[activeIdx];
  const meta           = CATEGORY_META[key];
  const label          = t(`category.items.${meta.catKey}.label`);
  const desc           = t(`category.items.${meta.catKey}.desc`);

  return (
    <section ref={sectionRef} className="py-16 md:py-24 lg:py-32 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto flex flex-col gap-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="default">{t("productCategories.badge")}</BracketLabel>
          <TextReveal
            text={t("productCategories.headline")}
            as="h2"
            trigger="scroll"
            className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.5fr] gap-0 border border-bg-border">
          {/* Category list */}
          <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible divide-x lg:divide-x-0 lg:divide-y divide-bg-border border-b lg:border-b-0 lg:border-r border-bg-border">
            {CATEGORY_KEYS.map((k, i) => {
              const m      = CATEGORY_META[k];
              const lbl    = t(`category.items.${m.catKey}.label`);
              const d      = t(`category.items.${m.catKey}.desc`);
              return (
                <button
                  key={k}
                  onClick={() => goTo(i)}
                  className="group relative flex items-start gap-4 px-5 py-4 text-left transition-colors duration-200 hover:bg-bg-surface shrink-0 lg:shrink"
                  style={activeIdx === i ? { background: `${m.accent}08` } : undefined}
                >
                  <div
                    className="absolute left-0 inset-y-0 w-0.5 transition-opacity duration-200 hidden lg:block"
                    style={{ background: m.accent, opacity: activeIdx === i ? 1 : 0 }}
                  />
                  <span
                    className="text-xl mt-0.5 shrink-0 transition-colors duration-200"
                    style={{ color: activeIdx === i ? m.accent : "#475569" }}
                  >
                    {m.icon}
                  </span>
                  <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-xs font-semibold tracking-wide transition-colors duration-200"
                        style={{ color: activeIdx === i ? m.accent : "#94a3b8" }}
                      >
                        {lbl}
                      </span>
                      <span className="text-[10px] text-text-muted font-mono whitespace-nowrap">{counts ? (counts[m.catKey] ?? 0) : "—"} {t("productCategories.solutions")}</span>
                    </div>
                    <p className="text-[11px] text-text-muted leading-relaxed hidden lg:block">{d}</p>
                  </div>
                  <span
                    className="text-xs shrink-0 mt-0.5 transition-colors duration-200"
                    style={{ color: activeIdx === i ? m.accent : "#334155" }}
                  >
                    →
                  </span>
                </button>
              );
            })}
          </div>

          {/* Demo panel */}
          <div className="flex flex-col bg-bg-card">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-bg-border bg-bg-surface">
              <div className="size-2.5 rounded-full bg-red-500/40" />
              <div className="size-2.5 rounded-full bg-yellow-500/40" />
              <div className="size-2.5 rounded-full bg-green-500/40" />
              <div className="flex-1 flex justify-center">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={key}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center gap-2"
                  >
                    <span className="text-sm" style={{ color: meta.accent }}>{meta.icon}</span>
                    <span className="text-xs text-text-muted font-mono tracking-widest">INAI — {label}</span>
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="w-16" />
            </div>

            <div className="p-6 flex-1 min-h-[300px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={key}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3 }}
                  className="h-full"
                >
                  <DemoComponent step={step} t={t} />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="h-px bg-bg-border">
              <div
                className="h-full transition-none"
                style={{ width: `${progress}%`, background: meta.accent, opacity: 0.6 }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
