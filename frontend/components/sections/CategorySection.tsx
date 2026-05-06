"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";
import { staggerContainer, staggerItem } from "@/lib/animations";
import { useT } from "@/lib/i18n";

const CATEGORY_META = [
  { slug: "crm",             key: "crm",             count: 6, accent: "#00d4d0", icon: "◈" },
  { slug: "ai_agents",       key: "ai_agents",       count: 6, accent: "#a855f7", icon: "◉" },
  { slug: "automations",     key: "automations",     count: 6, accent: "#34d399", icon: "◎" },
  { slug: "computer_vision", key: "computer_vision", count: 6, accent: "#60a5fa", icon: "◑" },
  { slug: "erp",             key: "erp",             count: 5, accent: "#fb923c", icon: "◐" },
  { slug: "analytics",       key: "analytics",       count: 5, accent: "#f472b6", icon: "◌" },
] as const;

type CategoryKey = typeof CATEGORY_META[number]["key"];

export function CategorySection() {
  const t = useT();
  const [active, setActive] = useState<string | null>(null);

  return (
    <section className="py-16 md:py-24 lg:py-32 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-10 md:gap-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="default">{t("category.badge")}</BracketLabel>
          <TextReveal
            text={t("category.headline")}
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
          {CATEGORY_META.map(({ slug, key, count, accent, icon }) => {
            const label = t(`category.items.${key as CategoryKey}.label`);
            const desc  = t(`category.items.${key as CategoryKey}.desc`);
            return (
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
                    <span className="font-mono text-[10px] text-text-muted tracking-widest">{count} {t("category.solutions")}</span>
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
                    {t("category.explore")}
                  </Link>
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
