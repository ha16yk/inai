"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";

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

type DemoProps = { step: number };

function RetailDemo({ step }: DemoProps) {
  const queryText = "Looking for wireless headphones under $200";
  const query = useTypewriter(queryText, 38, step >= 1);
  const done = query.length >= queryText.length;
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">[ AI SALES CRM ]</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex gap-2">
            <span className="text-text-muted shrink-0">Customer →</span>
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
              ? <span>AI scanning inventory<span className="animate-pulse">...</span></span>
              : <span>Match found ↓</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Sony WH-1000XM4 — $179</div>
            <div className="grid grid-cols-3 gap-x-3 text-text-muted">
              <span>Match <span className="text-green-400">94%</span></span>
              <span>Stock <span className="text-text-secondary">12 u</span></span>
              <span>CVR <span className="text-yellow-400">+34%</span></span>
            </div>
            <div className="text-text-muted">Recommended upsell: <span className="text-cyan-primary">carry case + warranty</span></div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function HealthcareDemo({ step }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">[ APPOINTMENT AI ]</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">New request ↓</div>
            <div className="text-text-secondary">Patient <span className="text-text-primary">John M., 45</span></div>
            <div className="text-text-secondary">Type <span className="text-text-primary">Cardiology follow-up</span></div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>Scanning doctor availability<span className="animate-pulse">...</span></span>
              : <span>Optimal slot found ↓</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Booked · Dr. Smith — Thu 2:30 PM</div>
            <div className="grid grid-cols-2 gap-1 text-text-muted">
              <span>SMS reminder <span className="text-green-400">sent ✓</span></span>
              <span>Records <span className="text-green-400">synced ✓</span></span>
            </div>
            <div className="text-text-muted">Conflict risk <span className="text-green-400">0%</span> · No double-booking</div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function LogisticsDemo({ step }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">[ ROUTE OPTIMIZER AI ]</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-secondary">Fleet <span className="text-text-primary">4 vehicles</span> · <span className="text-text-primary">23 stops</span></div>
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
              ? <span>Running optimization<span className="animate-pulse">...</span></span>
              : <span>Routes optimized ↓</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Route A — 12 stops reordered</div>
            <div className="grid grid-cols-3 gap-x-3 text-text-muted">
              <span>Saved <span className="text-green-400">47 min</span></span>
              <span>Fuel <span className="text-green-400">−8.3 L</span></span>
              <span>ETA <span className="text-text-secondary">14:22</span></span>
            </div>
            <div className="text-text-muted">Cost reduction <span className="text-cyan-primary">−23%</span> vs baseline</div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function FinanceDemo({ step }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">[ FRAUD DETECTION AI ]</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">Incoming transaction ↓</div>
            <div className="text-text-secondary">TXN <span className="text-text-primary">#8842</span> · <span className="text-text-primary">$3,847.00</span></div>
            <div className="text-text-secondary">Channel <span className="text-text-primary">Online</span> · 03:14 AM</div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>Pattern analysis<span className="animate-pulse">...</span></span>
              : <span>Risk assessment complete ↓</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-red-500/25 bg-red-500/5 p-3 flex flex-col gap-2">
            <div className="text-red-400 font-semibold">⚠ HIGH RISK · Score 94 / 100</div>
            <div className="text-text-muted">Geo-mismatch · Unusual hour · New device</div>
            <div className="flex gap-2 mt-1">
              <span className="px-3 py-1 border border-red-500/40 text-red-400">BLOCK</span>
              <span className="px-3 py-1 border border-bg-border text-text-muted">REVIEW</span>
            </div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function RealEstateDemo({ step }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">[ LEAD QUALIFIER AI ]</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">New lead ↓</div>
            <div className="text-text-secondary">Name <span className="text-text-primary">Sarah K.</span></div>
            <div className="text-text-secondary">Budget <span className="text-text-primary">$450K</span> · 3+ bed · Downtown</div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>Qualifying lead<span className="animate-pulse">...</span></span>
              : <span>Qualification complete ↓</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Score 92 / 100 — HOT LEAD</div>
            <div className="text-text-muted">8 matching properties found</div>
            <div className="grid grid-cols-2 gap-1 text-text-muted">
              <span>Pre-approval <span className="text-green-400">likely</span></span>
              <span>Intent <span className="text-yellow-400">high</span></span>
            </div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

function HospitalityDemo({ step }: DemoProps) {
  return (
    <div className="flex flex-col gap-3 font-mono text-xs">
      <div className="text-text-muted tracking-widest">[ GUEST EXPERIENCE AI ]</div>
      {step >= 1 && (
        <FadeIn>
          <div className="flex flex-col gap-1">
            <div className="text-text-muted">Check-in ↓</div>
            <div className="text-text-secondary">Guest <span className="text-text-primary">Michael R.</span> · Room 412</div>
            <div className="text-text-secondary">Stay <span className="text-text-primary">3 nights</span> · VIP tier</div>
          </div>
        </FadeIn>
      )}
      {step >= 2 && (
        <FadeIn>
          <div className="text-cyan-primary/70">
            {step === 2
              ? <span>Personalizing experience<span className="animate-pulse">...</span></span>
              : <span>Setup complete ↓</span>}
          </div>
        </FadeIn>
      )}
      {step >= 3 && (
        <FadeIn>
          <div className="border border-cyan-primary/25 bg-cyan-primary/5 p-3 flex flex-col gap-2">
            <div className="text-cyan-primary font-semibold">Experience configured</div>
            <div className="flex flex-col gap-1 text-text-muted">
              <span>Late checkout → <span className="text-green-400">extended to 2 PM ✓</span></span>
              <span>Breakfast → <span className="text-green-400">vegan menu set ✓</span></span>
              <span>Spa → <span className="text-green-400">preferred slot booked ✓</span></span>
            </div>
          </div>
        </FadeIn>
      )}
    </div>
  );
}

const INDUSTRIES = [
  { slug: "retail",      label: "Retail",      icon: "◈" },
  { slug: "healthcare",  label: "Healthcare",  icon: "◉" },
  { slug: "logistics",   label: "Logistics",   icon: "◎" },
  { slug: "finance",     label: "Finance",     icon: "◑" },
  { slug: "real_estate", label: "Real Estate", icon: "◐" },
  { slug: "hospitality", label: "Hospitality", icon: "◌" },
] as const;

const DEMOS: React.ComponentType<DemoProps>[] = [
  RetailDemo, HealthcareDemo, LogisticsDemo, FinanceDemo, RealEstateDemo, HospitalityDemo,
];

export function IndustriesSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(sectionRef, { amount: 0.35 });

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
      if (pct >= 100) setActiveIdx((i) => (i + 1) % INDUSTRIES.length);
    }, 50);
    return () => clearInterval(id);
  }, [activeIdx, isInView]);

  const DemoComponent = DEMOS[activeIdx];
  const industry = INDUSTRIES[activeIdx];

  return (
    <section ref={sectionRef} className="py-16 md:py-24 lg:py-32 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="default">By Industry</BracketLabel>
          <TextReveal
            text="Built for Your Sector"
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
                    key={industry.slug}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="font-mono text-xs text-text-muted tracking-widest"
                  >
                    {industry.icon} INAI — {industry.label}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="w-16" />
            </div>

            <div className="p-4 sm:p-6 min-h-[180px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={industry.slug}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                >
                  <DemoComponent step={step} />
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
            {INDUSTRIES.map(({ slug, label, icon }, i) => (
              <button
                key={slug}
                onClick={() => goTo(i)}
                className={`flex items-center gap-2 px-4 py-2 border font-mono text-xs tracking-widest uppercase transition-all duration-200 ${
                  activeIdx === i
                    ? "border-cyan-primary bg-cyan-primary/10 text-cyan-primary"
                    : "border-bg-border text-text-muted hover:border-bg-border/80 hover:text-text-secondary"
                }`}
              >
                <span>{icon}</span>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
