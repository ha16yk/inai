"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";
import { useT } from "@/lib/i18n";

const ADVANCE_MS = 6500;

function useTypewriter(text: string, speed = 38, active = true) {
  const [out, setOut] = useState("");
  useEffect(() => {
    if (!active) { setOut(""); return; }
    setOut("");
    let i = 0;
    const id = setInterval(() => {
      i++;
      setOut(text.slice(0, i));
      if (i >= text.length) clearInterval(id);
    }, speed);
    return () => clearInterval(id);
  }, [text, speed, active]);
  return out;
}

function FadeIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      {children}
    </motion.div>
  );
}

type TFn = (key: string) => string;
type DemoProps = { step: number; t: TFn };

function RetailDemo({ step, t }: DemoProps) {
  const queryText = t("industries.demos.retail.query");
  const query = useTypewriter(queryText, 38, step >= 1);
  const done = query.length >= queryText.length;
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">{t("industries.demos.retail.title")}</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex gap-2">
            <span className="text-text-muted shrink-0">{t("industries.demos.retail.customer")}</span>
            <span className="text-text-secondary">
              {query}
              {!done && <span className="animate-pulse">▌</span>}
            </span>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>{t("industries.demos.retail.scanning")}<span className="animate-pulse">...</span></span>
              : <span>{t("industries.demos.retail.matchFound")}</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Sony WH-1000XM4 — $179</div>
            <div className="grid grid-cols-3 gap-x-3 text-text-muted">
              <span>{t("industries.demos.retail.match")} <span className="text-green-400">94%</span></span>
              <span>{t("industries.demos.retail.stock")} <span className="text-text-secondary">12 u</span></span>
              <span>{t("industries.demos.retail.cvr")} <span className="text-yellow-400">+34%</span></span>
            </div>
            <div className="text-text-muted">{t("industries.demos.retail.upsell")} <span className="text-cyan-primary">carry case + warranty</span></div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function HealthcareDemo({ step, t }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">{t("industries.demos.healthcare.title")}</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">{t("industries.demos.healthcare.newRequest")}</div>
            <div className="text-text-secondary">{t("industries.demos.healthcare.patient")} <span className="text-text-primary">John M., 45</span></div>
            <div className="text-text-secondary">{t("industries.demos.healthcare.type")} <span className="text-text-primary">{t("industries.demos.healthcare.appointment")}</span></div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>{t("industries.demos.healthcare.scanning")}<span className="animate-pulse">...</span></span>
              : <span>{t("industries.demos.healthcare.slotFound")}</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">{t("industries.demos.healthcare.booked")}</div>
            <div className="grid grid-cols-2 gap-1 text-text-muted">
              <span>{t("industries.demos.healthcare.smsReminder")} <span className="text-green-400">{t("industries.demos.healthcare.sent")}</span></span>
              <span>{t("industries.demos.healthcare.records")} <span className="text-green-400">{t("industries.demos.healthcare.synced")}</span></span>
            </div>
            <div className="text-text-muted">{t("industries.demos.healthcare.conflictRisk")} <span className="text-green-400">0%</span> · {t("industries.demos.healthcare.noDoubleBooking")}</div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function LogisticsDemo({ step, t }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">{t("industries.demos.logistics.title")}</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-secondary">{t("industries.demos.logistics.fleet")} <span className="text-text-primary">4 {t("industries.demos.logistics.vehicles")}</span> · <span className="text-text-primary">23 {t("industries.demos.logistics.stops")}</span></div>
            <div className="flex gap-1.5 mt-1">
              {["V1", "V2", "V3", "V4"].map((v) => (
                <span key={v} className="px-2 py-0.5 border border-bg-border text-text-muted">{v}</span>
              ))}
            </div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>{t("industries.demos.logistics.running")}<span className="animate-pulse">...</span></span>
              : <span>{t("industries.demos.logistics.optimized")}</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Route A — 12 {t("industries.demos.logistics.reordered")}</div>
            <div className="grid grid-cols-3 gap-x-3 text-text-muted">
              <span>{t("industries.demos.logistics.saved")} <span className="text-green-400">47 min</span></span>
              <span>{t("industries.demos.logistics.fuel")} <span className="text-green-400">−8.3 L</span></span>
              <span>{t("industries.demos.logistics.eta")} <span className="text-text-secondary">14:22</span></span>
            </div>
            <div className="text-text-muted">{t("industries.demos.logistics.costReduction")} <span className="text-cyan-primary">−23%</span> {t("industries.demos.logistics.vsBaseline")}</div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function FinanceDemo({ step, t }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">{t("industries.demos.finance.title")}</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">{t("industries.demos.finance.incoming")}</div>
            <div className="text-text-secondary">{t("industries.demos.finance.txn")} <span className="text-text-primary">#8842</span> · <span className="text-text-primary">$3,847.00</span></div>
            <div className="text-text-secondary">{t("industries.demos.finance.channel")} <span className="text-text-primary">Online</span> · 03:14 AM</div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>{t("industries.demos.finance.analyzing")}<span className="animate-pulse">...</span></span>
              : <span>{t("industries.demos.finance.complete")}</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-red-500/25 bg-red-500/5 p-3 flex flex-col gap-2">
            <div className="text-red-400 font-semibold">⚠ {t("industries.demos.finance.highRisk")} · Score 94 / 100</div>
            <div className="text-text-muted">{t("industries.demos.finance.geoMismatch")}</div>
            <div className="flex gap-2 mt-1">
              <span className="px-3 py-1 border border-red-500/40 text-red-400">{t("industries.demos.finance.block")}</span>
              <span className="px-3 py-1 border border-bg-border text-text-muted">{t("industries.demos.finance.review")}</span>
            </div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function RealEstateDemo({ step, t }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">{t("industries.demos.real_estate.title")}</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">{t("industries.demos.real_estate.newLead")}</div>
            <div className="text-text-secondary">{t("industries.demos.real_estate.name")} <span className="text-text-primary">Sarah K.</span></div>
            <div className="text-text-secondary">{t("industries.demos.real_estate.budget")} <span className="text-text-primary">$450K</span> · 3+ bed · Downtown</div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>{t("industries.demos.real_estate.qualifying")}<span className="animate-pulse">...</span></span>
              : <span>{t("industries.demos.real_estate.complete")}</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Score 92 / 100 — {t("industries.demos.real_estate.hotLead")}</div>
            <div className="text-text-muted">8 {t("industries.demos.real_estate.properties")}</div>
            <div className="grid grid-cols-2 gap-1 text-text-muted">
              <span>{t("industries.demos.real_estate.preApproval")} <span className="text-green-400">{t("industries.demos.real_estate.likely")}</span></span>
              <span>{t("industries.demos.real_estate.intent")} <span className="text-yellow-400">{t("industries.demos.real_estate.high")}</span></span>
            </div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function HospitalityDemo({ step, t }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">{t("industries.demos.hospitality.title")}</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">{t("industries.demos.hospitality.checkIn")}</div>
            <div className="text-text-secondary">{t("industries.demos.hospitality.guest")} <span className="text-text-primary">Michael R.</span> · Room 412</div>
            <div className="text-text-secondary">{t("industries.demos.hospitality.stay")} <span className="text-text-primary">3 {t("industries.demos.hospitality.nights")}</span> · {t("industries.demos.hospitality.tier")}</div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>{t("industries.demos.hospitality.personalizing")}<span className="animate-pulse">...</span></span>
              : <span>{t("industries.demos.hospitality.complete")}</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">{t("industries.demos.hospitality.configured")}</div>
            <div className="flex flex-col gap-1 text-text-muted">
              <span>{t("industries.demos.hospitality.lateCheckout")} <span className="text-green-400">{t("industries.demos.hospitality.extendedTo")}</span></span>
              <span>{t("industries.demos.hospitality.breakfast")} <span className="text-green-400">{t("industries.demos.hospitality.veganMenu")}</span></span>
              <span>{t("industries.demos.hospitality.spa")} <span className="text-green-400">{t("industries.demos.hospitality.spaBooked")}</span></span>
            </div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

const INDUSTRY_SLUGS = ["retail", "healthcare", "logistics", "finance", "real_estate", "hospitality"] as const;
type IndustrySlug = typeof INDUSTRY_SLUGS[number];
const ICONS: Record<IndustrySlug, string> = {
  retail: "◈", healthcare: "◉", logistics: "◎", finance: "◑", real_estate: "◐", hospitality: "◌",
};
const DEMOS = [RetailDemo, HealthcareDemo, LogisticsDemo, FinanceDemo, RealEstateDemo, HospitalityDemo];

export function IndustriesSection() {
  const t = useT();
  const [activeIdx, setActiveIdx] = useState(0);
  const [step, setStep]           = useState(0);
  const [progress, setProgress]   = useState(0);
  const sectionRef                = useRef<HTMLDivElement>(null);
  const isInView                  = useInView(sectionRef, { amount: 0.35 });

  const goTo = useCallback((idx: number) => {
    setActiveIdx(idx);
    setProgress(0);
    setStep(0);
  }, []);

  useEffect(() => {
    if (!isInView) return;
    setStep(0);
    const t1 = setTimeout(() => setStep(1), 700);
    const t2 = setTimeout(() => setStep(2), 2000);
    const t3 = setTimeout(() => setStep(3), 3600);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [activeIdx, isInView]);

  useEffect(() => {
    if (!isInView) return;
    setProgress(0);
    const start = Date.now();
    const id = setInterval(() => {
      const pct = Math.min(((Date.now() - start) / ADVANCE_MS) * 100, 100);
      setProgress(pct);
      if (pct >= 100) setActiveIdx((i) => (i + 1) % INDUSTRY_SLUGS.length);
    }, 50);
    return () => clearInterval(id);
  }, [activeIdx, isInView]);

  const DemoComponent = DEMOS[activeIdx];
  const slug          = INDUSTRY_SLUGS[activeIdx];
  const label         = t(`industries.items.${slug}`);

  return (
    <section ref={sectionRef} className="py-16 md:py-24 lg:py-32 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="default">{t("industries.badge")}</BracketLabel>
          <TextReveal
            text={t("industries.headline")}
            as="h2"
            trigger="scroll"
            className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary"
          />
        </div>

        <div className="flex flex-col gap-5">
          <div className="border border-bg-border bg-bg-card overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-bg-border bg-bg-surface">
              <div className="size-2.5 rounded-full bg-red-500/40" />
              <div className="size-2.5 rounded-full bg-yellow-500/40" />
              <div className="size-2.5 rounded-full bg-green-500/40" />
              <div className="flex-1 flex justify-center">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={slug}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="font-mono text-xs text-text-muted tracking-widest"
                  >
                    {ICONS[slug]} INAI — {label}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="w-16" />
            </div>

            <div className="p-4 sm:p-6 min-h-[180px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={slug}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                >
                  <DemoComponent step={step} t={t} />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="h-px bg-bg-border">
              <div
                className="h-full bg-cyan-primary/50 transition-none"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-center">
            {INDUSTRY_SLUGS.map((s, i) => (
              <button
                key={s}
                onClick={() => goTo(i)}
                className={`flex items-center gap-2 px-4 py-2 border font-mono text-xs tracking-widest uppercase transition-all duration-200 ${
                  activeIdx === i
                    ? "border-cyan-primary bg-cyan-primary/10 text-cyan-primary"
                    : "border-bg-border text-text-muted hover:border-bg-border/80 hover:text-text-secondary"
                }`}
              >
                <span>{ICONS[s]}</span>
                {t(`industries.items.${s}`)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
