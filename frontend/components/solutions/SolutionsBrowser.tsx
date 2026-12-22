"use client";

import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { Card3D } from "@/components/ui/Card3D";
import { useLanguage, useT } from "@/lib/i18n/context";
import {
  CATEGORY_META,
  solutionIn,
  type Category,
  type Solution,
} from "@/lib/data/solution-meta";

const CATEGORIES = Object.entries(CATEGORY_META) as [Category, (typeof CATEGORY_META)[Category]][];

function ComplexityDots({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="w-1.5 h-1.5 rounded-full"
          style={{ background: i < value ? "#00d4d0" : "#1a1a2e" }}
        />
      ))}
    </div>
  );
}

/**
 * The catalogue browser. Receives the solutions as a prop from the server
 * component that reads them, rather than importing a hardcoded array — the
 * catalogue lives in the database now.
 */
export function SolutionsBrowser({ solutions }: { solutions: Solution[] }) {
  const t = useT();
  const { lang } = useLanguage();
  const localized = useMemo(() => solutions.map((s) => solutionIn(s, lang)), [solutions, lang]);
  const FEATURED = localized;
  const [activeCategory, setActiveCategory] = useState<Category | "all">("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const cat = new URLSearchParams(window.location.search).get("category");
    if (cat && cat in CATEGORY_META) setActiveCategory(cat as Category);
  }, []);

  const countByCategory = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of localized) counts[s.category] = (counts[s.category] ?? 0) + 1;
    return counts;
  }, [localized]);

  const filtered = useMemo(() => {
    return FEATURED.filter((s) => {
      if (activeCategory !== "all" && s.category !== activeCategory) return false;
      if (query) {
        const q = query.toLowerCase();
        if (!s.title.toLowerCase().includes(q) && !s.short_desc.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [activeCategory, query]);

  return (
    <>
      <Navbar />
      <main className="pt-24 min-h-screen">

        {/* Hero */}
        <section className="py-12 md:py-24 px-4 sm:px-6 border-b border-bg-border">
          <div className="max-w-7xl mx-auto flex flex-col gap-10 md:gap-14">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-10">
              <div className="flex flex-col gap-5 max-w-2xl">
                <BracketLabel variant="cyan">{t("solutions.badge")}</BracketLabel>
                <h1 className="font-display text-[clamp(2.4rem,5vw,4.5rem)] font-black tracking-tight text-text-primary leading-none">
                  {t("solutions.headline")}<br />
                  <span className="text-cyan-primary">{t("solutions.headlineAccent")}</span>
                </h1>
                <p className="font-body text-sm text-text-secondary leading-relaxed max-w-lg">
                  {t("solutions.sub")}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0 w-full lg:w-auto">
                <Link href="/discover" className="w-full sm:w-auto">
                  <Button variant="outlined" size="md" className="w-full sm:w-auto">{t("solutions.findSolution")}</Button>
                </Link>
                <Link href="/book-demo" className="w-full sm:w-auto">
                  <Button variant="filled" size="md" className="w-full sm:w-auto">{t("solutions.bookCall")}</Button>
                </Link>
              </div>
            </div>

            {/* Stats strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-bg-border">
              {[
                { value: String(localized.length), label: t("solutions.stats.solutions") },
                { value: String(Object.values(countByCategory).filter((n) => n > 0).length), label: t("solutions.stats.categories") },
                { value: "2–8 wks", label: t("solutions.stats.deploy")    },
                { value: "24 hrs",  label: t("solutions.stats.quote")     },
              ].map(({ value, label }) => (
                <div key={label} className="bg-bg-base px-6 py-5 flex flex-col gap-1">
                  <span className="font-mono text-2xl font-black text-cyan-primary tabular-nums">{value}</span>
                  <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Catalog */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-12 flex flex-col gap-6 md:gap-8">
          <BracketLabel variant="default">{t("solutions.browse")}</BracketLabel>

          {/* Filters */}
          <div className="flex flex-col gap-5 pb-8 border-b border-bg-border">
            <div className="relative max-w-md">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("solutions.searchPlaceholder")}
                className="w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 pl-9 font-body text-base text-text-primary placeholder:text-text-muted transition-colors duration-200 min-h-[44px]"
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">⌕</span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveCategory("all")}
                className={`font-mono text-[10px] tracking-widest uppercase px-3 py-2.5 border transition-colors duration-200 min-h-[44px] ${
                  activeCategory === "all"
                    ? "border-text-secondary text-text-primary bg-bg-card"
                    : "border-bg-border text-text-muted hover:border-text-muted"
                }`}
              >
                {t("solutions.allCount")} ({localized.length})
              </button>
              {CATEGORIES.map(([slug, meta]) => (
                <button
                  key={slug}
                  onClick={() => setActiveCategory(activeCategory === slug ? "all" : slug)}
                  className="font-mono text-[10px] tracking-widest uppercase px-3 py-2.5 border transition-colors duration-200 min-h-[44px]"
                  style={
                    activeCategory === slug
                      ? { borderColor: meta.accent, color: meta.accent, background: `${meta.accent}12` }
                      : { borderColor: "#1a1a2e", color: "#6b7280" }
                  }
                >
                  {meta.icon} {meta.label} ({countByCategory[slug] ?? 0})
                </button>
              ))}
            </div>
          </div>

          {/* Results count */}
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
              {filtered.length} {t("solutions.count")}
            </span>
            {(activeCategory !== "all" || query) && (
              <button
                onClick={() => { setActiveCategory("all"); setQuery(""); }}
                className="font-mono text-[9px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors"
              >
                {t("solutions.clearFilters")}
              </button>
            )}
          </div>

          {/* Grid */}
          <AnimatePresence mode="popLayout">
            {filtered.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="py-24 text-center"
              >
                <p className="font-mono text-sm text-text-muted">{t("solutions.noMatch")}</p>
                <button
                  onClick={() => { setActiveCategory("all"); setQuery(""); }}
                  className="mt-4 font-mono text-[10px] text-cyan-primary hover:text-text-primary tracking-widest uppercase transition-colors"
                >
                  {t("solutions.clearFiltersLink")}
                </button>
              </motion.div>
            ) : (
              <motion.div key="grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filtered.map((s) => {
                  const cat = CATEGORY_META[s.category];
                  return (
                    <motion.div
                      key={s.slug}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <Card3D accent={cat.accent} className="h-full">
                        <Link
                          href={`/solutions/${s.slug}`}
                          className="group relative bg-bg-base hover:bg-bg-card transition-colors duration-300 flex flex-col gap-5 p-7 h-full border border-bg-border"
                        >
                          <div
                            className="absolute inset-x-0 top-0 h-px opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                            style={{ background: `linear-gradient(90deg, transparent, ${cat.accent}, transparent)` }}
                          />
                          {s.featured && (
                            <div
                              className="absolute top-3 right-3 font-mono text-[8px] tracking-widest px-2 py-0.5 border"
                              style={{ color: cat.accent, borderColor: `${cat.accent}40`, background: `${cat.accent}10` }}
                            >
                              {t("solutions.featured")}
                            </div>
                          )}
                          <span
                            className="font-mono text-[9px] tracking-widest uppercase w-fit"
                            style={{ color: cat.accent }}
                          >
                            {cat.icon} {cat.label}
                          </span>
                          <div className="flex flex-col gap-2 flex-1">
                            <h3 className="font-display text-base font-semibold text-text-primary tracking-tight leading-snug">
                              {s.title}
                            </h3>
                            <p className="font-body text-xs text-text-secondary leading-relaxed">{s.short_desc}</p>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {s.industries.slice(0, 3).map((ind) => (
                              <span key={ind} className="font-mono text-[8px] px-1.5 py-0.5 border border-bg-border text-text-muted">
                                {ind}
                              </span>
                            ))}
                            {s.industries.length > 3 && (
                              <span className="font-mono text-[8px] px-1.5 py-0.5 text-text-muted">
                                +{s.industries.length - 3}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between pt-4 border-t border-bg-border/40">
                            <div className="flex flex-col gap-1">
                              <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase">{t("solutions.complexity")}</span>
                              <ComplexityDots value={s.complexity} />
                            </div>
                            <div className="flex flex-col gap-1 text-right">
                              <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase">{t("solutions.pricing")}</span>
                              <span className="font-mono text-[10px] text-cyan-primary">{t("solutions.custom")}</span>
                            </div>
                          </div>
                          <p className="font-body text-[10px] text-text-muted leading-snug italic">{s.roi_estimate}</p>
                        </Link>
                      </Card3D>
                    </motion.div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bottom CTA */}
          <div className="mt-8 py-20 border-t border-bg-border">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-px bg-bg-border">
              <div className="bg-bg-base p-6 md:p-10 flex flex-col gap-5">
                <BracketLabel variant="cyan">{t("solutions.cta.notSure")}</BracketLabel>
                <h2 className="font-display text-2xl font-black text-text-primary leading-tight">
                  {t("solutions.cta.findMatch")}
                </h2>
                <p className="font-body text-sm text-text-secondary leading-relaxed max-w-sm">
                  {t("solutions.cta.findMatchSub")}
                </p>
                <div>
                  <Link href="/discover">
                    <Button variant="filled" size="md">{t("solutions.cta.startDiscovery")}</Button>
                  </Link>
                </div>
              </div>
              <div className="bg-bg-base p-6 md:p-10 flex flex-col gap-5">
                <BracketLabel variant="default">{t("solutions.cta.knowWhat")}</BracketLabel>
                <h2 className="font-display text-2xl font-black text-text-primary leading-tight">
                  {t("solutions.cta.getQuote")}
                </h2>
                <p className="font-body text-sm text-text-secondary leading-relaxed max-w-sm">
                  {t("solutions.cta.getQuoteSub")}
                </p>
                <div>
                  <Link href="/book-demo">
                    <Button variant="outlined" size="md">{t("solutions.cta.requestQuote")}</Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
