"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { NeuralSphere } from "@/components/3d/NeuralSphere";
import { TextReveal } from "@/components/animations/TextReveal";
import { Button } from "@/components/ui/Button";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { staggerContainer, staggerItem } from "@/lib/animations";
import { useT } from "@/lib/i18n";

export function HeroSection({ solutionCount }: { solutionCount: number | null }) {
  const t = useT();

  const STATS = [
    { display: solutionCount == null ? "—" : String(solutionCount), label: t("hero.stats.solutions") },
    { display: "120+", label: t("hero.stats.clients")    },
    { display: "6",    label: t("hero.stats.industries") },
    { display: "98%",  label: t("hero.stats.uptime")     },
  ];

  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden">
      {/* Three.js sphere */}
      <div className="absolute inset-0 z-0">
        <NeuralSphere />
      </div>

      {/* Radial vignette */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 80% 80% at 50% 50%, transparent 20%, rgba(8,8,8,0.7) 70%, #080808 100%)",
        }}
      />

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-5xl mx-auto gap-8 pt-24">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
        >
          <BracketLabel variant="cyan">{t("hero.badge")}</BracketLabel>
        </motion.div>

        <TextReveal
          text={t("hero.headline")}
          as="h1"
          trigger="mount"
          delay={0.3}
          className="font-display text-[clamp(2.4rem,6vw,5.5rem)] font-black leading-[1.05] tracking-tight text-text-primary"
        />

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 1.1 }}
          className="font-body text-base sm:text-lg text-text-secondary max-w-xl leading-relaxed"
        >
          {t("hero.sub")}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 1.3 }}
          className="flex flex-col sm:flex-row items-center gap-4"
        >
          <Link href="/solutions" data-track="cta_click" data-track-label="Explore Solutions — Hero">
            <Button variant="filled" size="lg">{t("hero.cta1")}</Button>
          </Link>
          <Link href="/book-demo" data-track="cta_click" data-track-label="Book a Demo — Hero">
            <Button variant="outlined" size="lg">{t("hero.cta2")}</Button>
          </Link>
        </motion.div>

        {/* Stats */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-2 sm:grid-cols-4 gap-8 mt-8 w-full max-w-2xl"
        >
          {STATS.map((s, i) => (
            <motion.div
              key={i}
              variants={staggerItem}
              className="flex flex-col items-center gap-1"
            >
              <span className="font-mono text-3xl font-black text-cyan-primary tabular-nums">
                {s.display}
              </span>
              <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
                {s.label}
              </span>
            </motion.div>
          ))}
        </motion.div>
      </div>

      {/* Scroll hint */}
      <motion.div
        className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2, duration: 0.6 }}
      >
        <motion.div
          className="w-px h-10 bg-gradient-to-b from-text-muted to-transparent"
          animate={{ scaleY: [0, 1, 0], originY: 0 }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        />
      </motion.div>
    </section>
  );
}
