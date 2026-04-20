"use client";

import { useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { clsx } from "clsx";
import { BracketLabel } from "./BracketLabel";
import { staggerItem } from "@/lib/animations";

interface SolutionCardProps {
  title: string;
  shortDesc: string;
  category: string;
  pricingFrom?: number;
  complexityRating?: number;
  roiEstimate?: string;
  slug?: string;
  isFeatured?: boolean;
  onClick?: () => void;
}

const categoryColors: Record<string, string> = {
  crm: "text-cyan-primary border-cyan-primary/30",
  ai_agents: "text-violet-mid border-violet-mid/30",
  automations: "text-emerald-400 border-emerald-400/30",
  computer_vision: "text-blue-400 border-blue-400/30",
  erp: "text-orange-400 border-orange-400/30",
  analytics: "text-pink-400 border-pink-400/30",
};

const categoryGlows: Record<string, string> = {
  crm: "rgba(0, 212, 208, 0.12)",
  ai_agents: "rgba(168, 85, 247, 0.12)",
  automations: "rgba(52, 211, 153, 0.12)",
  computer_vision: "rgba(96, 165, 250, 0.12)",
  erp: "rgba(251, 146, 60, 0.12)",
  analytics: "rgba(244, 114, 182, 0.12)",
};

export function SolutionCard({
  title,
  shortDesc,
  category,
  pricingFrom,
  complexityRating = 1,
  roiEstimate,
  isFeatured = false,
  onClick,
}: SolutionCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  // 3D tilt via motion values
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const glowX = useMotionValue(50);
  const glowY = useMotionValue(50);

  const springConfig = { stiffness: 200, damping: 20 };
  const springRotateX = useSpring(rotateX, springConfig);
  const springRotateY = useSpring(rotateY, springConfig);

  // Glow follows cursor within card
  const glowOpacity = useMotionValue(0);
  const springGlowOpacity = useSpring(glowOpacity, { stiffness: 100, damping: 15 });

  const glowBg = useTransform(
    [glowX, glowY],
    ([x, y]) =>
      `radial-gradient(200px circle at ${x}% ${y}%, ${categoryGlows[category] ?? "rgba(0,212,208,0.1)"}, transparent 70%)`,
  );

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (e.clientX - cx) / (rect.width / 2);
    const dy = (e.clientY - cy) / (rect.height / 2);
    rotateX.set(-dy * 8);
    rotateY.set(dx * 8);
    glowX.set(((e.clientX - rect.left) / rect.width) * 100);
    glowY.set(((e.clientY - rect.top) / rect.height) * 100);
    glowOpacity.set(1);
  }

  function handleMouseLeave() {
    rotateX.set(0);
    rotateY.set(0);
    glowOpacity.set(0);
  }

  const categoryLabel = category.replace("_", " ").toUpperCase();

  return (
    <motion.div
      variants={staggerItem}
      style={{ perspective: 1000 }}
      className="cursor-pointer"
      onClick={onClick}
    >
      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX: springRotateX,
          rotateY: springRotateY,
          transformStyle: "preserve-3d",
        }}
        whileHover={{ y: -8, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } }}
        className={clsx(
          "relative h-full rounded-none border border-bg-border bg-bg-card",
          "transition-all duration-300 group",
          "hover:border-opacity-60",
          isFeatured && "border-cyan-primary/30",
        )}
      >
        {/* Cursor-following glow */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-none opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{ background: glowBg, opacity: springGlowOpacity }}
        />

        {/* Top edge glow line */}
        <div
          className={clsx(
            "absolute inset-x-0 top-0 h-px opacity-0 group-hover:opacity-100 transition-opacity duration-500",
            "bg-gradient-to-r from-transparent via-cyan-primary to-transparent",
          )}
        />

        <div className="relative z-10 p-4 md:p-6 flex flex-col gap-4 h-full">
          {/* Header row */}
          <div className="flex items-start justify-between gap-2">
            <BracketLabel
              variant={category === "crm" ? "cyan" : category === "ai_agents" ? "violet" : "default"}
              className={categoryColors[category]}
            >
              {categoryLabel}
            </BracketLabel>

            {isFeatured && (
              <BracketLabel variant="cyan" className="text-[10px]">
                FEATURED
              </BracketLabel>
            )}
          </div>

          {/* Title */}
          <h3 className="font-display text-base font-semibold text-text-primary leading-snug tracking-tight group-hover:text-cyan-primary transition-colors duration-300">
            {title}
          </h3>

          {/* Description */}
          <p className="font-body text-xs text-text-secondary leading-relaxed flex-1">
            {shortDesc}
          </p>

          {/* Footer stats */}
          <div className="flex items-center justify-between pt-4 border-t border-bg-border mt-auto">
            {/* Complexity dots */}
            <div className="flex items-center gap-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className={clsx(
                    "size-1.5 rounded-full transition-colors duration-300",
                    i < complexityRating
                      ? "bg-cyan-primary"
                      : "bg-bg-border",
                  )}
                />
              ))}
            </div>

            {/* Price */}
            {pricingFrom && (
              <span className="font-mono text-[10px] text-text-muted tracking-wider">
                FROM {pricingFrom.toLocaleString()} AMD
              </span>
            )}
          </div>

          {/* ROI tag */}
          {roiEstimate && (
            <div className="font-mono text-[10px] text-cyan-dark tracking-widest uppercase opacity-70">
              ↑ {roiEstimate}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
