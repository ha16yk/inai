"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";
import { staggerContainer, staggerItem } from "@/lib/animations";

const CATEGORIES = [
  { slug: "crm",             label: "CRM Systems",      desc: "Intelligent customer relationship management that remembers everything.",  count: 6, accent: "#00d4d0", icon: "◈" },
  { slug: "ai_agents",       label: "AI Agents",         desc: "Autonomous agents that handle your business processes 24/7.",              count: 6, accent: "#a855f7", icon: "◉" },
  { slug: "automations",     label: "Automations",       desc: "End-to-end workflow automation across all your tools.",                    count: 6, accent: "#34d399", icon: "◎" },
  { slug: "computer_vision", label: "Computer Vision",   desc: "Eyes for your business — detection, recognition, analysis.",              count: 6, accent: "#60a5fa", icon: "◑" },
  { slug: "erp",             label: "ERP & Operations",  desc: "Streamline inventory, HR, procurement and operations.",                   count: 5, accent: "#fb923c", icon: "◐" },
  { slug: "analytics",       label: "Data & Analytics",  desc: "Turn raw data into competitive advantages.",                              count: 5, accent: "#f472b6", icon: "◌" },
] as const;

export function CategorySection() {
  const [active, setActive] = useState<string | null>(null);

  return (
    <section className="py-16 md:py-24 lg:py-32 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-10 md:gap-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="default">Browse by Category</BracketLabel>
          <TextReveal
            text="Everything Your Business Needs"
            as="h2"
            trigger="scroll"
            className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary"
          />
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-80px" }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-bg-border"
        >
          {CATEGORIES.map(({ slug, label, desc, count, accent, icon }) => (
            <motion.button
              key={slug}
              variants={staggerItem}
              onClick={() => setActive(active === slug ? null : slug)}
              className="group relative bg-bg-base p-6 lg:p-8 text-left transition-colors duration-300 hover:bg-bg-card min-h-[44px]"
              style={{ boxShadow: active === slug ? `inset 0 0 0 1px ${accent}` : undefined }}
            >
              <div
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                style={{ background: `radial-gradient(300px circle at 0% 0%, ${accent}12, transparent 70%)` }}
              />
              <div
                className="absolute inset-x-0 top-0 h-px opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
              />

              <div className="relative z-10 flex flex-col gap-4">
                <div className="flex items-start justify-between">
                  <span className="text-3xl" style={{ color: accent }}>{icon}</span>
                  <span className="font-mono text-[10px] text-text-muted tracking-widest">{count} solutions</span>
                </div>
                <div className="flex flex-col gap-2">
                  <h3
                    className="font-display text-base font-semibold text-text-primary tracking-tight group-hover:transition-colors duration-300"
                    style={{ color: active === slug ? accent : undefined }}
                  >
                    {label}
                  </h3>
                  <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
                </div>
                <Link
                  href={`/categories/${slug}`}
                  className="font-mono text-[10px] tracking-widest uppercase transition-colors duration-200"
                  style={{ color: accent }}
                  onClick={(e) => e.stopPropagation()}
                >
                  Explore →
                </Link>
              </div>
            </motion.button>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
