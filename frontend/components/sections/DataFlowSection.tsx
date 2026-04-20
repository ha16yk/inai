"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { DataFlowCanvas } from "@/components/3d/DataFlowCanvas";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

const METRIC_VALUES = ["< 200ms", "99.9%", "4.2M+", "12 LLMs"];

/**
 * Scroll-pinned section: DataFlowCanvas backdrop + metric counters animate in.
 * Applies: 3d-web-experience, scroll-experience (sticky narrative beat)
 */
export function DataFlowSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const METRICS = [
    { value: METRIC_VALUES[0], label: "Average Response Time" },
    { value: METRIC_VALUES[1], label: "Model Uptime"          },
    { value: METRIC_VALUES[2], label: "Daily AI Inferences"   },
    { value: METRIC_VALUES[3], label: "Models in Stack"       },
  ];

  useEffect(() => {
    const section = sectionRef.current;
    const content = contentRef.current;
    if (!section || !content) return;

    const items = content.querySelectorAll<HTMLDivElement>(".metric-item");
    gsap.set(items, { opacity: 0, y: 30 });

    const st = ScrollTrigger.create({
      trigger: section,
      start: "top 60%",
      once: true,
      onEnter: () => {
        gsap.to(items, {
          opacity: 1,
          y: 0,
          duration: 0.8,
          ease: "power3.out",
          stagger: 0.12,
        });
      },
    });

    return () => st.kill();
  }, []);

  return (
    <section ref={sectionRef} className="relative py-16 md:py-24 lg:py-32 overflow-hidden bg-bg-base">
      {/* 3D canvas — full bleed behind content */}
      <div className="absolute inset-0 z-0 opacity-60">
        <DataFlowCanvas />
      </div>

      {/* Gradient overlay top + bottom fades */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            "linear-gradient(to bottom, #080808 0%, transparent 18%, transparent 82%, #080808 100%)",
        }}
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-10 md:gap-16">
        {/* Header */}
        <div className="flex flex-col items-center gap-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <BracketLabel variant="cyan">Infrastructure</BracketLabel>
          </motion.div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary"
          >
            Real-Time AI, Constantly Running
          </motion.h2>
          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="font-body text-sm text-text-secondary max-w-md leading-relaxed"
          >
            Our multi-model infrastructure processes millions of inferences daily across voice, vision, language and automation pipelines.
          </motion.p>
        </div>

        {/* Metrics */}
        <div ref={contentRef} className="grid grid-cols-2 lg:grid-cols-4 gap-0 w-full max-w-4xl">
          {METRICS.map(({ value, label }, i) => (
            <div
              key={i}
              className="metric-item flex flex-col items-center gap-2 p-8 border-r border-bg-border/40 last:border-r-0"
            >
              <span className="font-mono text-2xl font-black text-cyan-primary tabular-nums">
                {value}
              </span>
              <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase text-center">
                {label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
