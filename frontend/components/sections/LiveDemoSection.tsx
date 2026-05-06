"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Button } from "@/components/ui/Button";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export function LiveDemoSection() {
  const t          = useT();
  const borderRef  = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const border  = borderRef.current;
    const content = contentRef.current;
    if (!border || !content) return;

    gsap.set(content, { opacity: 0, y: 40 });

    const st = ScrollTrigger.create({
      trigger: border,
      start: "top 75%",
      once: true,
      onEnter: () => {
        gsap.to(content, { opacity: 1, y: 0, duration: 1, ease: "power3.out" });
      },
    });

    return () => st.kill();
  }, []);

  const demoTypes = [0, 1, 2, 3].map((i) => t(`liveDemo.demoTypes.${i}`));

  return (
    <section className="py-16 md:py-24 lg:py-32 px-4 sm:px-6 bg-bg-surface">
      <div className="max-w-7xl mx-auto">
        <div
          ref={borderRef}
          className="relative p-px overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, rgba(0,212,208,0.4), rgba(168,85,247,0.2), rgba(0,212,208,0.1))",
          }}
        >
          {/* Animated scanning line */}
          <motion.div
            className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-primary to-transparent"
            animate={{ x: ["-100%", "100%"] }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          />

          <div className="bg-bg-surface p-8 sm:p-16 lg:p-24">
            <div ref={contentRef} className="flex flex-col lg:flex-row items-center justify-between gap-12">
              <div className="flex flex-col gap-6 max-w-xl">
                <BracketLabel variant="cyan">{t("liveDemo.badge")}</BracketLabel>

                <h2 className="font-display text-[clamp(1.8rem,4vw,3.2rem)] font-black tracking-tight text-text-primary leading-tight">
                  {t("liveDemo.headline")}{" "}
                  <span className="text-cyan-primary">{t("liveDemo.headlineAccent")}</span>
                </h2>

                <p className="font-body text-sm text-text-secondary leading-relaxed">
                  {t("liveDemo.sub")}
                </p>

                <div className="flex flex-wrap gap-3">
                  {demoTypes.map((demo) => (
                    <span
                      key={demo}
                      className="font-mono text-[10px] tracking-widest text-text-muted border border-bg-border px-3 py-1.5 uppercase"
                    >
                      {demo}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-4 shrink-0">
                <Link href="/solutions">
                  <Button variant="filled" size="lg">{t("liveDemo.cta1")}</Button>
                </Link>
                <Link href="/book-demo">
                  <Button variant="outlined" size="lg">{t("liveDemo.cta2")}</Button>
                </Link>
                <span className="font-mono text-[10px] text-text-muted text-center tracking-widest">
                  {t("liveDemo.noSignup")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
