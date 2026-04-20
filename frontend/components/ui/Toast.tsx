"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { clsx } from "clsx";
import { toastSlide } from "@/lib/animations";

type ToastType = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextValue {
  toast: (opts: Omit<ToastItem, "id">) => void;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const icons: Record<ToastType, string> = {
  success: "✓",
  error: "✕",
  info: "i",
  warning: "!",
};

const typeStyles: Record<ToastType, { border: string; icon: string; accent: string }> = {
  success: {
    border: "border-emerald-500/40",
    icon: "text-emerald-400 bg-emerald-400/10",
    accent: "bg-emerald-500",
  },
  error: {
    border: "border-red-500/40",
    icon: "text-red-400 bg-red-400/10",
    accent: "bg-red-500",
  },
  info: {
    border: "border-cyan-primary/40",
    icon: "text-cyan-primary bg-cyan-primary/10",
    accent: "bg-cyan-primary",
  },
  warning: {
    border: "border-amber-500/40",
    icon: "text-amber-400 bg-amber-400/10",
    accent: "bg-amber-500",
  },
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const styles = typeStyles[item.type];

  return (
    <motion.div
      layout
      variants={toastSlide}
      initial="initial"
      animate="animate"
      exit="exit"
      className={clsx(
        "relative flex items-start gap-3 w-80 overflow-hidden",
        "bg-bg-surface border rounded-none p-4",
        "shadow-[0_8px_32px_rgba(0,0,0,0.6)]",
        styles.border,
      )}
      onClick={onDismiss}
      role="alert"
    >
      {/* Left accent bar */}
      <div className={clsx("absolute left-0 inset-y-0 w-0.5", styles.accent)} />

      {/* Icon */}
      <div
        className={clsx(
          "flex-none size-7 rounded-full flex items-center justify-center",
          "font-mono text-xs font-bold",
          styles.icon,
        )}
      >
        {icons[item.type]}
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0 pt-0.5">
        <p className="font-mono text-xs font-semibold text-text-primary uppercase tracking-widest">
          {item.title}
        </p>
        {item.message && (
          <p className="mt-1 text-xs text-text-secondary font-body leading-relaxed">
            {item.message}
          </p>
        )}
      </div>

      {/* Dismiss */}
      <button
        className="flex-none text-text-muted hover:text-text-primary transition-colors text-xs font-mono mt-0.5"
        onClick={(e) => { e.stopPropagation(); onDismiss(); }}
        aria-label="Dismiss"
      >
        ✕
      </button>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((opts: Omit<ToastItem, "id">) => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-4), { ...opts, id }]);
    setTimeout(() => dismiss(id), 4000);
  }, [dismiss]);

  const success = useCallback((title: string, message?: string) => toast({ type: "success", title, message }), [toast]);
  const error   = useCallback((title: string, message?: string) => toast({ type: "error",   title, message }), [toast]);
  const info    = useCallback((title: string, message?: string) => toast({ type: "info",    title, message }), [toast]);
  const warning = useCallback((title: string, message?: string) => toast({ type: "warning", title, message }), [toast]);

  return (
    <ToastContext.Provider value={{ toast, success, error, info, warning }}>
      {children}

      {/* Toast stack — bottom-right */}
      <div className="fixed bottom-6 right-6 z-[9997] flex flex-col gap-3 items-end">
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
