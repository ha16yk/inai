"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { gsap } from "gsap";

interface PreloaderProps {
  onComplete: () => void;
}

/**
 * AVA-style full-screen preloader:
 * 1. Black screen — monospace counter 000 → 100
 * 2. "INAI" fades in at 80%
 * 3. Screen splits top/bottom at 100, revealing page underneath
 *
 * Applies: antigravity-design-expert (weightless wipe),
 *          scroll-experience (cinematic narrative),
 *          frontend-ui-dark-ts (dark first impression)
 */
export function Preloader({ onComplete }: PreloaderProps) {
  const counterRef = useRef<HTMLSpanElement>(null);
  const topPanelRef = useRef<HTMLDivElement>(null);
  const bottomPanelRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const coordsRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          // Slight delay so split panels clear before React unmount
          setTimeout(() => {
            setVisible(false);
            onComplete();
          }, 200);
        },
      });

      // 1. Count 0 → 100 over 1.8s
      const obj = { val: 0 };
      tl.to(obj, {
        val: 100,
        duration: 1.8,
        ease: "power2.inOut",
        onUpdate() {
          if (counterRef.current) {
            counterRef.current.textContent = String(Math.round(obj.val)).padStart(3, "0");
          }
        },
      });

      // 2. Fade logo in at 80% (1.44s into timeline = 0.8 * 1.8)
      tl.to(
        logoRef.current,
        { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" },
        1.44,
      );

      // 3. Fade out counter + coords at end
      tl.to(
        [counterRef.current, coordsRef.current],
        { opacity: 0, duration: 0.3, ease: "power1.out" },
        "+=0.1",
      );

      // 4. Screen split — top panel slides up, bottom slides down
      tl.to(
        topPanelRef.current,
        { yPercent: -100, duration: 0.8, ease: "power3.inOut" },
        "-=0.1",
      ).to(
        bottomPanelRef.current,
        { yPercent: 100, duration: 0.8, ease: "power3.inOut" },
        "<",
      );
    });

    return () => ctx.revert();
  }, [onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.01 } }}
          className="fixed inset-0 z-[9990] pointer-events-none select-none"
          aria-hidden
        >
          {/* Top panel */}
          <div
            ref={topPanelRef}
            className="absolute inset-x-0 top-0 h-1/2 bg-bg-base origin-top will-change-transform"
          />

          {/* Bottom panel */}
          <div
            ref={bottomPanelRef}
            className="absolute inset-x-0 bottom-0 h-1/2 bg-bg-base origin-bottom will-change-transform"
          />

          {/* Content layer — sits between panels, hidden by them */}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10">
            {/* Logo — starts invisible */}
            <div
              ref={logoRef}
              className="flex flex-col items-center gap-2 opacity-0 translate-y-4"
            >
              {/* Wordmark */}
              <span
                className="font-display text-5xl font-black tracking-[0.3em] text-text-primary uppercase"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                INAI
              </span>
              {/* Tagline bracket */}
              <span className="font-mono text-[10px] tracking-[0.25em] text-text-muted uppercase">
                [ AI Solutions Platform ]
              </span>
            </div>

            {/* Counter */}
            <div className="absolute bottom-10 left-10 flex items-end gap-3">
              <span
                ref={counterRef}
                className="font-mono text-[clamp(4rem,12vw,9rem)] font-black leading-none text-text-primary tabular-nums"
                style={{ fontFeatureSettings: '"tnum"' }}
              >
                000
              </span>
              <span className="font-mono text-xs text-text-muted mb-3 tracking-widest">%</span>
            </div>

            {/* Coordinates — AVA-style bottom-right */}
            <div
              ref={coordsRef}
              className="absolute bottom-10 right-10 font-mono text-[10px] text-text-muted text-right leading-relaxed tracking-widest"
            >
              <div>40.1872° N</div>
              <div>44.5152° E</div>
              <div className="mt-1 text-text-muted/50">YEREVAN, AM</div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
