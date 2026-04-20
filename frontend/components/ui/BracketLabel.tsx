"use client";

import { motion } from "framer-motion";
import { clsx } from "clsx";
import { bracketReveal } from "@/lib/animations";

interface BracketLabelProps {
  children: React.ReactNode;
  className?: string;
  /** Animate on mount */
  animate?: boolean;
  /** Color variant */
  variant?: "default" | "cyan" | "violet" | "muted";
}

const variantClasses = {
  default: "text-text-secondary",
  cyan: "text-cyan-primary",
  violet: "text-violet-mid",
  muted: "text-text-muted",
};

export function BracketLabel({
  children,
  className,
  animate = false,
  variant = "default",
}: BracketLabelProps) {
  const Wrapper = animate ? motion.span : "span";
  const motionProps = animate
    ? { variants: bracketReveal, initial: "hidden", whileInView: "visible", viewport: { once: true } }
    : {};

  return (
    <Wrapper
      className={clsx(
        "inline-flex items-center gap-1",
        "font-mono text-xs uppercase tracking-[0.15em]",
        variantClasses[variant],
        className,
      )}
      {...motionProps}
    >
      <span className="opacity-60">[</span>
      <span>{children}</span>
      <span className="opacity-60">]</span>
    </Wrapper>
  );
}
