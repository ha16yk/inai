"use client";

import { motion } from "framer-motion";
import { clsx } from "clsx";
import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "filled" | "outlined" | "ghost";
type Size = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  glow?: boolean;
  loading?: boolean;
}

const variantClasses: Record<Variant, string> = {
  filled: [
    "bg-cyan-primary text-bg-base font-semibold",
    "hover:bg-cyan-glow hover:shadow-glow-cyan",
    "active:scale-[0.97]",
    "border border-transparent",
  ].join(" "),

  outlined: [
    "bg-transparent text-text-primary font-medium",
    "border border-bg-border",
    "hover:border-cyan-primary hover:text-cyan-primary hover:shadow-glow-cyan",
    "active:scale-[0.97]",
  ].join(" "),

  ghost: [
    "bg-transparent text-text-secondary font-medium",
    "border border-transparent",
    "hover:text-text-primary hover:bg-bg-hover",
    "active:scale-[0.97]",
  ].join(" "),
};

const sizeClasses: Record<Size, string> = {
  sm: "px-4 py-2 text-xs tracking-widest min-h-[44px]",
  md: "px-6 py-3 text-sm tracking-widest min-h-[44px]",
  lg: "px-8 py-4 text-sm tracking-widest min-h-[44px]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { variant = "filled", size = "md", glow = false, loading = false, className, children, disabled, ...props },
    ref,
  ) => {
    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className={clsx(
          // Base
          "relative inline-flex items-center justify-center gap-2",
          "font-mono uppercase tracking-widest",
          "transition-all duration-300",
          "cursor-pointer select-none outline-none",
          "focus-visible:ring-2 focus-visible:ring-cyan-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base",
          "disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none",
          // Variant
          variantClasses[variant],
          // Size
          sizeClasses[size],
          // Glow override
          glow && "shadow-glow-cyan",
          className,
        )}
        disabled={disabled || loading}
        {...(props as React.ComponentPropsWithoutRef<typeof motion.button>)}
      >
        {loading ? (
          <>
            <span className="size-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
            <span className="opacity-70">{children}</span>
          </>
        ) : (
          children
        )}

        {/* Subtle inner shine on filled variant */}
        {variant === "filled" && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-[inherit] bg-gradient-to-b from-white/20 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-300"
          />
        )}
      </motion.button>
    );
  },
);

Button.displayName = "Button";
