"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";


/**
 * AI Problem Matcher — quick text mode + 5-step wizard mode.
 * Phase 7 wires the actual Claude API; this is the UI shell.
 *
 * Applies: antigravity-design-expert (glassmorphism input panel),
 *          scroll-experience (scroll-triggered entrance)
 */
export function MatcherSection() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  function handleQuickAnalyze() {
    if (!query.trim()) return;
    setLoading(true);
    // Phase 7: call POST /api/match-solutions
    setTimeout(() => setLoading(false), 1800); // placeholder
  }

  return (
    <section className="relative py-16 md:py-24 lg:py-32 px-4 sm:px-6 overflow-hidden">
      {/* Background grid accent */}
      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,212,208,1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,212,208,1) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      <div className="relative max-w-4xl mx-auto flex flex-col items-center gap-12">
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="cyan">AI-Powered Matching</BracketLabel>
          <TextReveal
            text="Find Your Perfect AI Solution"
            as="h2"
            trigger="scroll"
            className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary"
          />
          <p className="font-body text-sm text-text-secondary max-w-md">
            Describe your business challenge and our AI will match you with the
            exact solutions from our catalog.
          </p>
        </div>

        <div className="w-full flex flex-col gap-4">
          <div className="relative">
            <textarea
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Describe your business problem — e.g. 'We manually track 300 client follow-ups in spreadsheets and lose deals because of slow response times...'"
              rows={5}
              className="w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none resize-none p-4 font-body text-sm text-text-primary placeholder:text-text-muted leading-relaxed transition-colors duration-200"
            />
            <div className="absolute bottom-3 right-3 font-mono text-[10px] text-text-muted">
              {query.length} / 500
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              variant="filled"
              size="md"
              onClick={handleQuickAnalyze}
              disabled={!query.trim() || loading}
            >
              {loading ? "Analyzing..." : "Analyze Problem"}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

