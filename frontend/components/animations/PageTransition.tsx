"use client";

import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePathname } from "next/navigation";

/**
 * Black overlay sweeps in → out on every route change.
 * Wrap page content with this in layout.tsx.
 *
 * Applies: scroll-experience (cinematic transition between sections),
 *          antigravity-design-expert (smooth, never snap)
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // The first mount (and therefore the server HTML) renders at full opacity —
  // the preloader's panel split does the initial reveal; without this, served
  // HTML ships opacity:0. The flag lives on the motion.div, NOT on
  // AnimatePresence: presence-level initial={false} propagates through
  // PresenceContext and would freeze every descendant's mount animation
  // (hero stagger, navbar slide) on the first route.
  const firstMount = useRef(true);
  useEffect(() => {
    firstMount.current = false;
  }, []);

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={pathname}
        initial={firstMount.current ? false : { opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.3 } }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
