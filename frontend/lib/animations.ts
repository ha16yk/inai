/**
 * Shared Framer Motion variants — InAi design system
 * Antigravity principle: nothing snaps instantly, everything floats in
 */

export const fadeUp = {
  initial: { opacity: 0, y: 40 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 20 },
  transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};

export const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.4, ease: "easeOut" },
};

export const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.12,
      delayChildren: 0.1,
    },
  },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  },
};

// Page-level black overlay sweep
export const pageTransition = {
  initial: { scaleY: 0, originY: 0 },
  animate: { scaleY: 0, originY: 0 },
  exit: { scaleY: 1, originY: 0 },
  transition: { duration: 0.6, ease: [0.76, 0, 0.24, 1] as [number, number, number, number] },
};

export const pageEnter = {
  initial: { scaleY: 1, originY: 1 },
  animate: { scaleY: 0, originY: 1 },
  transition: { duration: 0.6, ease: [0.76, 0, 0.24, 1] as [number, number, number, number] },
};

// Card float — antigravity hover lift
export const cardFloat = {
  rest: {
    y: 0,
    boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  },
  hover: {
    y: -8,
    boxShadow: "0 20px 60px rgba(0, 212, 208, 0.15), 0 8px 32px rgba(0,0,0,0.6)",
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  },
};

// Glow pulse for accent elements
export const glowPulse = {
  animate: {
    boxShadow: [
      "0 0 20px rgba(0, 212, 208, 0.2)",
      "0 0 40px rgba(0, 212, 208, 0.4)",
      "0 0 20px rgba(0, 212, 208, 0.2)",
    ],
    transition: { duration: 2, repeat: Infinity, ease: "easeInOut" },
  },
};

// Bracket label reveal — characters slide in from left
export const bracketReveal = {
  hidden: { opacity: 0, x: -16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  },
};

// Scale on tap
export const tapScale = {
  whileTap: { scale: 0.97, transition: { duration: 0.1 } },
};

// Toast slide in from right
export const toastSlide = {
  initial: { opacity: 0, x: 80, scale: 0.95 },
  animate: { opacity: 1, x: 0, scale: 1 },
  exit: { opacity: 0, x: 80, scale: 0.95 },
  transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
};
