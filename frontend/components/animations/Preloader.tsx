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
  const rootRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const counterWrapRef = useRef<HTMLDivElement>(null);
  const topPanelRef = useRef<HTMLDivElement>(null);
  const bottomPanelRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const coordsRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  // The parent re-renders on every soft navigation (it subscribes to
  // usePathname) and hands us a fresh onComplete each time. The timeline must
  // not restart because of that — it runs once per mount, reading the latest
  // callback through a ref.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  });

  // The full page now exists underneath the curtain; without a scroll lock a
  // wheel flick or touch drag during the intro drops the visitor mid-page.
  useEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: () => {
          // Panels are fully off-screen here — hand control back immediately
          // so the revealed page is interactive without a dead window.
          setVisible(false);
          onCompleteRef.current();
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

      // 3. Fade out counter (with its % glyph) + coords at end
      tl.to(
        [counterWrapRef.current, coordsRef.current],
        { opacity: 0, duration: 0.3, ease: "power1.out" },
        "+=0.1",
      );

      // 4. Screen split — top panel slides up, bottom slides down. From the
      // moment the reveal starts, input passes through to the page, and the
      // wordmark fades so it never double-exposes over the content.
      tl.to(
        topPanelRef.current,
        { yPercent: -100, duration: 0.8, ease: "power3.inOut" },
        "-=0.1",
      ).to(
        bottomPanelRef.current,
        { yPercent: 100, duration: 0.8, ease: "power3.inOut" },
        "<",
      ).set(
        rootRef.current,
        { pointerEvents: "none" },
        "<",
      ).to(
        logoRef.current,
        { opacity: 0, duration: 0.4, ease: "power1.out" },
        "<",
      );
    });

    return () => ctx.revert();
    // Deliberately mount-only: onComplete identity changes must not replay
    // the intro (see onCompleteRef above).
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          ref={rootRef}
          data-preloader-overlay
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.01 } }}
          className="fixed inset-0 z-[9990] pointer-events-auto select-none"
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
            <div ref={counterWrapRef} className="absolute bottom-10 left-10 flex items-end gap-3">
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
