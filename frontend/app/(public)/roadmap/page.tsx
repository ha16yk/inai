"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";

const FloatingOrb = dynamic(
  () => import("@/components/3d/FloatingOrb").then((m) => m.FloatingOrb),
  { ssr: false },
);

const QUARTERS = [
  {
    label: "Q1 2026",
    status: "live",
    items: [
      { title: "AI Solution Catalog — 73 solutions", done: true },
      { title: "Client portal with project tracker", done: true },
      { title: "Qualification chatbot (6-question)", done: true },
      { title: "Multi-model support agent", done: true },
      { title: "Bank transfer payment integration", done: true },
    ],
  },
  {
    label: "Q2 2026",
    status: "in-progress",
    items: [
      { title: "Voice AI demo (Retell AI integration)", done: false },
      { title: "CV / face-detection demo", done: false },
      { title: "Armenian language full localisation (AM)", done: false },
      { title: "Referral programme launch", done: false },
      { title: "n8n automation template library", done: false },
    ],
  },
  {
    label: "Q3 2026",
    status: "planned",
    items: [
      { title: "White-label client deployments", done: false },
      { title: "Public API for solution integrations", done: false },
      { title: "Mobile app (React Native)", done: false },
      { title: "Advanced analytics dashboard v2", done: false },
      { title: "Marketplace for third-party AI modules", done: false },
    ],
  },
  {
    label: "Q4 2026",
    status: "planned",
    items: [
      { title: "Custom fine-tuned models per industry", done: false },
      { title: "Real-time co-pilot for CRM/ERP", done: false },
      { title: "Autonomous billing & usage optimiser", done: false },
      { title: "Enterprise SSO + audit logs", done: false },
      { title: "GDPR-compliant EU region deployment", done: false },
    ],
  },
];

const STATUS_COLORS: Record<string, string> = {
  "live":        "text-emerald-400 border-emerald-400/30 bg-emerald-400/5",
  "in-progress": "text-cyan-primary border-cyan-primary/30 bg-cyan-primary/5",
  "planned":     "text-text-muted border-bg-border bg-transparent",
};

const STATUS_LABELS: Record<string, string> = {
  "live":        "Live",
  "in-progress": "In Progress",
  "planned":     "Planned",
};

export default function RoadmapPage() {
  return (
    <>
      <Navbar />
      <main className="pt-24 pb-32 min-h-screen">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 md:pt-16">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 mb-16">
            <div className="flex flex-col gap-4">
              <BracketLabel variant="cyan">Product Roadmap</BracketLabel>
              <h1 className="font-display text-[clamp(2rem,5vw,4rem)] font-black tracking-tight text-text-primary">
                What We&apos;re Building
              </h1>
              <p className="font-body text-sm text-text-secondary leading-relaxed max-w-lg">
                Our public roadmap. We ship every two weeks and update this page
                as priorities shift. Have a feature request?{" "}
                <a href="/book-demo" className="text-cyan-primary hover:underline">
                  Tell us.
                </a>
              </p>
            </div>
            <div className="hidden lg:block shrink-0">
              <FloatingOrb size={160} color="#34d399" speed={0.6} />
            </div>
          </div>

          {/* Timeline */}
          <div className="flex flex-col gap-12">
            {QUARTERS.map(({ label, status, items }, qi) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: qi * 0.08 }}
                className="flex flex-col gap-5"
              >
                {/* Quarter header */}
                <div className="flex items-center gap-4">
                  {/* Pulse dot */}
                  <div className="relative shrink-0 w-2.5 h-2.5">
                    <div
                      className="absolute inset-0 rounded-full"
                      style={{
                        background: status === "live" ? "#34d399" : status === "in-progress" ? "#00d4d0" : "#374151",
                      }}
                    />
                    {status !== "planned" && (
                      <motion.div
                        className="absolute inset-0 rounded-full"
                        style={{
                          background: status === "live" ? "#34d399" : "#00d4d0",
                        }}
                        animate={{ scale: [1, 2.2, 1], opacity: [0.6, 0, 0.6] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                      />
                    )}
                  </div>
                  <span className="font-mono text-[11px] tracking-widest text-text-muted uppercase">
                    {label}
                  </span>
                  <span
                    className={`font-mono text-[9px] tracking-widest uppercase px-2 py-1 border ${STATUS_COLORS[status]}`}
                  >
                    {STATUS_LABELS[status]}
                  </span>
                  <div className="flex-1 h-px bg-bg-border" />
                </div>

                {/* Items */}
                <div className="flex flex-col gap-3 pl-4 border-l border-bg-border/50">
                  {items.map(({ title, done }, ii) => (
                    <motion.div
                      key={ii}
                      initial={{ opacity: 0, x: -12 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.4, delay: qi * 0.06 + ii * 0.05 }}
                      className="flex items-center gap-3"
                    >
                      {/* Checkbox */}
                      <div
                        className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                          done
                            ? "border-emerald-400/60 bg-emerald-400/10"
                            : "border-bg-border"
                        }`}
                      >
                        {done && (
                          <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                            <path d="M1.5 4L3.5 6L6.5 2" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </div>
                      <span
                        className={`font-body text-sm leading-relaxed ${
                          done ? "text-text-secondary line-through" : "text-text-primary"
                        }`}
                      >
                        {title}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            ))}
          </div>

          {/* Bottom CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mt-20 p-8 border border-cyan-primary/20 bg-cyan-primary/3 flex flex-col gap-4"
          >
            <span className="font-mono text-[10px] tracking-widest text-cyan-primary uppercase">
              Request a Feature
            </span>
            <p className="font-body text-sm text-text-secondary leading-relaxed">
              Building something specific? We take custom AI development requests and often
              add client-requested features to the public product.
            </p>
            <a
              href="/book-demo"
              className="inline-block font-mono text-xs tracking-widest text-cyan-primary hover:text-text-primary transition-colors duration-200 uppercase"
            >
              Book a Discovery Call →
            </a>
          </motion.div>
        </div>
      </main>
      <Footer />
    </>
  );
}
