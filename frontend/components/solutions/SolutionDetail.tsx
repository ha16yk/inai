"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import dynamic from "next/dynamic";

const CRMDemo        = dynamic(() => import("@/components/demos/CRMDemo").then((m) => m.CRMDemo),        { ssr: false });
const VoiceAgentDemo = dynamic(() => import("@/components/demos/VoiceAgentDemo").then((m) => m.VoiceAgentDemo), { ssr: false });
const AutomationDemo = dynamic(() => import("@/components/demos/AutomationDemo").then((m) => m.AutomationDemo), { ssr: false });
const CVDemo         = dynamic(() => import("@/components/demos/CVDemo").then((m) => m.CVDemo),         { ssr: false });
const ERPDemo        = dynamic(() => import("@/components/demos/ERPDemo").then((m) => m.ERPDemo),        { ssr: false });
const AnalyticsDemo  = dynamic(() => import("@/components/demos/AnalyticsDemo").then((m) => m.AnalyticsDemo), { ssr: false });
import { useLanguage } from "@/lib/i18n";
import {
  categoryMeta,
  pricingMeta,
  solutionIn,
  type Solution,
} from "@/lib/data/solution-meta";

const DEMO_MAP: Record<string, React.ComponentType> = {
  crm:        CRMDemo,
  voice:      VoiceAgentDemo,
  automation: AutomationDemo,
  cv:         CVDemo,
  vision:     CVDemo,   // legacy alias: the catalogue canonicalised on "cv"
  erp:        ERPDemo,
  analytics:  AnalyticsDemo,
};

const CATEGORY_DEMO_FALLBACK: Record<string, string> = {
  crm:             "crm",
  ai_agents:       "voice",
  automations:     "automation",
  computer_vision: "vision",
  erp:             "erp",
  analytics:       "analytics",
};

function ComplexityDots({ value }: { value: number }) {
  const labels = ["", "Simple", "Low", "Medium", "High", "Expert"];
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="w-2 h-2 rounded-full"
            style={{ background: i < value ? "#00d4d0" : "#1a1a2e" }}
          />
        ))}
      </div>
      <span className="font-mono text-[10px] text-text-muted tracking-widest">{labels[value]}</span>
    </div>
  );
}

interface SolutionDetailProps {
  solution: Solution;
  similar: Solution[];
}

export function SolutionDetail({ solution, similar }: SolutionDetailProps) {
  const { lang } = useLanguage();
  const s = solutionIn(solution, lang);
  const similarLocal = similar.map((item) => solutionIn(item, lang));

  const cat     = categoryMeta(s.category);
  const pricing = pricingMeta(s.pricing_tier);
  const demoKey = s.demo_type ?? CATEGORY_DEMO_FALLBACK[s.category] ?? null;
  const DemoComponent = demoKey ? (DEMO_MAP[demoKey] ?? null) : null;

  return (
    <div className="flex flex-col">
      {/* ── Breadcrumb ────────────────────────────────────────────────── */}
      <div className="border-b border-bg-border px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center gap-2 font-mono text-[10px] text-text-muted tracking-widest">
          <Link href="/solutions" className="hover:text-text-primary transition-colors uppercase">Solutions</Link>
          <span>/</span>
          <Link href={`/categories/${s.category}`} className="hover:text-text-primary transition-colors uppercase" style={{ color: cat.accent }}>
            {cat.label}
          </Link>
          <span>/</span>
          <span className="text-text-secondary uppercase">{s.title}</span>
        </div>
      </div>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section
        className="relative py-20 px-6 overflow-hidden"
        style={{ background: `radial-gradient(ellipse 60% 60% at 70% 50%, ${cat.accent}0e, transparent 70%)` }}
      >
        <div className="max-w-7xl mx-auto grid lg:grid-cols-[1fr_420px] gap-16 items-start">
          {/* Left */}
          <div className="flex flex-col gap-6">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <BracketLabel variant={s.category === "crm" ? "cyan" : s.category === "ai_agents" ? "violet" : "default"}>
                {cat.icon} {cat.label}
              </BracketLabel>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1 }}
              className="font-display text-[clamp(2rem,4vw,3.5rem)] font-black tracking-tight text-text-primary leading-[1.05]"
            >
              {s.title}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2 }}
              className="font-body text-sm text-text-secondary leading-relaxed max-w-xl"
            >
              {s.long_desc}
            </motion.p>

            {/* Industries */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="flex flex-wrap gap-2"
            >
              {s.industries.map((ind) => (
                <span key={ind} className="font-mono text-[9px] px-2 py-1 border border-bg-border text-text-muted tracking-widest">
                  {ind}
                </span>
              ))}
            </motion.div>

            {/* ROI */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="flex items-start gap-3 p-4 border-l-2"
              style={{ borderColor: cat.accent }}
            >
              <div className="flex flex-col gap-1">
                <span className="font-mono text-[9px] tracking-widest uppercase" style={{ color: cat.accent }}>Typical ROI</span>
                <span className="font-body text-sm text-text-primary">{s.roi_estimate}</span>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="flex flex-wrap gap-3"
            >
              <Link href="/book-demo">
                <Button variant="filled" size="lg">Get This Solution →</Button>
              </Link>
              <Link href="/solutions">
                <Button variant="outlined" size="md">← Back to Catalog</Button>
              </Link>
            </motion.div>
          </div>

          {/* Right — Pricing card */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="border border-bg-border bg-bg-card flex flex-col gap-0 sticky top-28"
          >
            {/* Tier header */}
            <div
              className="px-6 py-5 border-b border-bg-border"
              style={{ background: `${pricing.color}08` }}
            >
              <div className="flex items-center justify-between">
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-[9px] tracking-widest uppercase" style={{ color: pricing.color }}>
                    {pricing.label} Tier
                  </span>
                  <span className="font-display text-2xl font-black text-text-primary">
                    {pricing.price}
                  </span>
                </div>
                <span className="font-display text-3xl" style={{ color: cat.accent }}>
                  {cat.icon}
                </span>
              </div>
            </div>

            {/* Meta */}
            <div className="flex flex-col gap-0">
              <div className="flex items-center justify-between px-6 py-3 border-b border-bg-border/40">
                <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">Complexity</span>
                <ComplexityDots value={s.complexity} />
              </div>
              <div className="flex items-center justify-between px-6 py-3 border-b border-bg-border/40">
                <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">Category</span>
                <span className="font-mono text-[10px]" style={{ color: cat.accent }}>{cat.label}</span>
              </div>
              <div className="flex items-center justify-between px-6 py-3 border-b border-bg-border/40">
                <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">Deploy Time</span>
                <span className="font-mono text-[10px] text-text-primary">
                  {s.complexity <= 2 ? "1–2 weeks" : s.complexity === 3 ? "3–4 weeks" : "5–8 weeks"}
                </span>
              </div>
              <div className="flex items-center justify-between px-6 py-3">
                <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">Support</span>
                <span className="font-mono text-[10px] text-emerald-400">Included</span>
              </div>
            </div>

            {/* CTA */}
            <div className="px-6 py-5 border-t border-bg-border flex flex-col gap-3">
              <Link href="/book-demo" className="block">
                <Button variant="filled" size="lg" className="w-full">
                  Book a Free Demo →
                </Button>
              </Link>
              <p className="font-mono text-[9px] text-text-muted tracking-widest text-center">
                30-min call • No commitment • Fixed quote
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Pain Points ────────────────────────────────────────────────── */}
      <section className="py-20 px-6 bg-bg-surface border-t border-bg-border">
        <div className="max-w-7xl mx-auto flex flex-col gap-12">
          <div className="flex flex-col gap-3">
            <BracketLabel variant="default">Problems This Solves</BracketLabel>
            <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
              Sound Familiar?
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {s.pain_points.map((p, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="flex items-start gap-4 p-5 border border-bg-border bg-bg-card"
              >
                <span className="font-mono text-xs text-text-muted mt-0.5 shrink-0 tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="font-body text-sm text-text-secondary leading-relaxed">{p}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ───────────────────────────────────────────────────── */}
      {s.features.length > 0 && <section className="py-20 px-6">
        <div className="max-w-7xl mx-auto flex flex-col gap-12">
          <div className="flex flex-col gap-3">
            <BracketLabel variant={s.category === "crm" ? "cyan" : s.category === "ai_agents" ? "violet" : "default"}>
              What&apos;s Included
            </BracketLabel>
            <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
              {s.features.length} Features, Production-Ready
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {s.features.map((f, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.06 }}
                className="flex items-start gap-3 p-4 border border-bg-border bg-bg-card group hover:border-opacity-60 transition-colors duration-200"
              >
                <span className="mt-0.5 shrink-0" style={{ color: cat.accent }}>◆</span>
                <span className="font-body text-sm text-text-secondary leading-relaxed">{f}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>}

      {/* ── Live Demo ──────────────────────────────────────────────────── */}
      {DemoComponent && (
        <section className="py-20 px-6 bg-bg-surface border-t border-b border-bg-border">
          <div className="max-w-4xl mx-auto flex flex-col gap-10">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <BracketLabel variant={s.category === "crm" ? "cyan" : s.category === "ai_agents" ? "violet" : "default"}>
                  Live Demo
                </BracketLabel>
                <span
                  className="font-mono text-[9px] px-2 py-0.5 border animate-pulse tracking-widest"
                  style={{ color: cat.accent, borderColor: `${cat.accent}40` }}
                >
                  INTERACTIVE
                </span>
              </div>
              <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
                See It Working Right Now
              </h2>
              <p className="font-body text-sm text-text-secondary leading-relaxed max-w-lg">
                This is a live demo of the {s.title}. No sign-up required — interact with it directly below.
              </p>
            </div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <DemoComponent />
            </motion.div>
          </div>
        </section>
      )}

      {/* ── Process ────────────────────────────────────────────────────── */}
      <section className="py-20 px-6">
        <div className="max-w-7xl mx-auto flex flex-col gap-12">
          <div className="flex flex-col gap-3 items-center text-center">
            <BracketLabel variant="default">Delivery Process</BracketLabel>
            <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
              From Call to Live in{" "}
              {s.complexity <= 2 ? "1–2 Weeks" : s.complexity === 3 ? "3–4 Weeks" : "5–8 Weeks"}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-0 border border-bg-border">
            {[
              { n: "01", title: "Discovery Call",    desc: "30-min scoping session. We understand your exact use case and constraints." },
              { n: "02", title: "Fixed Quote",        desc: "You receive a detailed proposal with timeline and fixed price within 24 hours." },
              { n: "03", title: "Build & Test",       desc: "We build, QA, and deploy to staging. You review and approve before go-live." },
              { n: "04", title: "Live + Support",     desc: "Go live with full handover. Ongoing support and monitoring included." },
            ].map(({ n, title, desc }, i) => (
              <motion.div
                key={n}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
                className="flex flex-col gap-4 p-7 border-r border-bg-border last:border-r-0 relative"
              >
                <div
                  className="absolute inset-x-0 top-0 h-px"
                  style={{ background: `linear-gradient(90deg, ${cat.accent}60, transparent)` }}
                />
                <span className="font-mono text-3xl font-black opacity-15 select-none" style={{ color: cat.accent }}>
                  {n}
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="font-display text-sm font-semibold text-text-primary">{title}</h3>
                  <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Similar Solutions ──────────────────────────────────────────── */}
      {similar.length > 0 && (
        <section className="py-20 px-6 bg-bg-surface border-t border-bg-border">
          <div className="max-w-7xl mx-auto flex flex-col gap-10">
            <div className="flex items-center justify-between">
              <div className="flex flex-col gap-2">
                <BracketLabel variant="default">More {cat.label}</BracketLabel>
                <h2 className="font-display text-xl font-black text-text-primary">Similar Solutions</h2>
              </div>
              <Link href={`/categories/${s.category}`}>
                <Button variant="outlined" size="sm">View All →</Button>
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-bg-border">
              {similarLocal.map((sim) => {
                const simPricing = pricingMeta(sim.pricing_tier);
                return (
                  <Link
                    key={sim.slug}
                    href={`/solutions/${sim.slug}`}
                    className="group bg-bg-base hover:bg-bg-card transition-colors duration-300 flex flex-col gap-4 p-6 relative"
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-px opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                      style={{ background: `linear-gradient(90deg, transparent, ${cat.accent}, transparent)` }}
                    />
                    <h3 className="font-display text-sm font-semibold text-text-primary tracking-tight">
                      {sim.title}
                    </h3>
                    <p className="font-body text-xs text-text-secondary leading-relaxed flex-1">
                      {sim.short_desc}
                    </p>
                    <span className="font-mono text-[10px]" style={{ color: simPricing.color }}>
                      {simPricing.price} →
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── Final CTA ─────────────────────────────────────────────────── */}
      <section
        className="py-24 px-6 relative overflow-hidden"
        style={{ background: `linear-gradient(135deg, ${cat.accent}08 0%, transparent 60%)` }}
      >
        <div className="max-w-3xl mx-auto flex flex-col items-center gap-8 text-center relative z-10">
          <BracketLabel variant={s.category === "crm" ? "cyan" : s.category === "ai_agents" ? "violet" : "default"}>
            Ready to Deploy
          </BracketLabel>
          <h2 className="font-display text-[clamp(1.8rem,4vw,3rem)] font-black tracking-tight text-text-primary">
            Get {s.title} for Your Business
          </h2>
          <p className="font-body text-sm text-text-secondary max-w-lg leading-relaxed">
            Book a 30-minute discovery call. We&apos;ll map your exact use case, give you a fixed
            quote, and have you live in {s.complexity <= 2 ? "1–2 weeks" : s.complexity === 3 ? "3–4 weeks" : "5–8 weeks"}.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link href="/book-demo">
              <Button variant="filled" size="lg">Book Free Discovery Call →</Button>
            </Link>
            <Link href="/solutions">
              <Button variant="outlined" size="lg">Explore More Solutions</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
