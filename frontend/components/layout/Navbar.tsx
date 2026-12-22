"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useScroll, useMotionValueEvent } from "framer-motion";
import { useState } from "react";
import { clsx } from "clsx";
import { Button } from "@/components/ui/Button";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, role, loading } = useAuth();
  const { scrollY } = useScroll();
  const t = useT();

  const NAV_LINKS = [
    { label: t("nav.solutions"), href: "/solutions" },
    { label: t("nav.discover"),  href: "/discover"  },
    { label: t("nav.bookDemo"),  href: "/book-demo" },
  ];

  useMotionValueEvent(scrollY, "change", (y) => {
    setScrolled(y > 60);
  });

  return (
    <motion.header
      className={clsx(
        "fixed inset-x-0 top-0 z-[100] transition-all duration-500",
        scrolled
          ? "bg-bg-base/80 backdrop-blur-md border-b border-bg-border/60"
          : "bg-transparent border-b border-transparent",
      )}
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
    >
      <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 shrink-0 group">
          <span className="font-display text-xl font-black tracking-[0.25em] text-text-primary uppercase group-hover:text-cyan-primary transition-colors duration-300">
            INAI
          </span>
          <BracketLabel variant="cyan" className="text-[9px] hidden sm:flex">
            AI
          </BracketLabel>
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              className={clsx(
                "font-mono text-xs tracking-widest uppercase transition-colors duration-200",
                pathname.startsWith(href)
                  ? "text-cyan-primary"
                  : "text-text-secondary hover:text-text-primary",
              )}
            >
              {label}
            </Link>
          ))}
        </div>

        {/* Right actions */}
        <div className="hidden md:flex items-center gap-4">
          <LanguageSwitcher />
          {!loading && !user && (
            <Link href="/auth/signin">
              <Button variant="outlined" size="sm">{t("nav.signIn")}</Button>
            </Link>
          )}
          {!loading && (
            user ? (
              role === "admin" ? (
                <Link href="/admin">
                  <Button variant="filled" size="sm">{t("nav.admin")}</Button>
                </Link>
              ) : role === "developer" ? (
                <Link href="/developer">
                  <Button variant="filled" size="sm">{t("nav.dashboard")}</Button>
                </Link>
              ) : (
                <Link href="/dashboard">
                  <Button variant="filled" size="sm">{t("nav.dashboard")}</Button>
                </Link>
              )
            ) : (
              <Link href="/solutions">
                <Button variant="filled" size="sm">{t("nav.getStarted")}</Button>
              </Link>
            )
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          className="md:hidden flex flex-col gap-1.5 p-3 min-w-[44px] min-h-[44px] items-center justify-center"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={t("nav.toggleMenu")}
        >
          <span className={clsx("block w-5 h-px bg-text-primary transition-all duration-300", menuOpen && "rotate-45 translate-y-2")} />
          <span className={clsx("block w-5 h-px bg-text-primary transition-all duration-300", menuOpen && "opacity-0")} />
          <span className={clsx("block w-5 h-px bg-text-primary transition-all duration-300", menuOpen && "-rotate-45 -translate-y-2")} />
        </button>
      </nav>

      {/* Mobile menu */}
      {menuOpen && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          className="md:hidden bg-bg-surface/95 backdrop-blur-md border-b border-bg-border px-6 py-4 flex flex-col gap-1"
        >
          {NAV_LINKS.map(({ label, href }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className="font-mono text-sm tracking-widest uppercase text-text-secondary hover:text-text-primary transition-colors min-h-[52px] flex items-center"
            >
              {label}
            </Link>
          ))}
          <div className="flex flex-col gap-3 pt-4 border-t border-bg-border">
            <LanguageSwitcher className="self-start" />
            <Link href="/book-demo" onClick={() => setMenuOpen(false)} data-track="cta_click" data-track-label="Book Demo — Mobile Nav">
              <Button variant="outlined" size="sm" className="w-full">{t("nav.bookDemo")}</Button>
            </Link>
            {!loading && !user && (
              <Link href="/auth/signin" onClick={() => setMenuOpen(false)}>
                <Button variant="outlined" size="sm" className="w-full">{t("nav.signIn")}</Button>
              </Link>
            )}
            {!loading && (
              user ? (
                role === "admin" ? (
                  <Link href="/admin" onClick={() => setMenuOpen(false)}>
                    <Button variant="filled" size="sm" className="w-full">{t("nav.admin")}</Button>
                  </Link>
                ) : role === "developer" ? (
                  <Link href="/developer" onClick={() => setMenuOpen(false)}>
                    <Button variant="filled" size="sm" className="w-full">{t("nav.dashboard")}</Button>
                  </Link>
                ) : (
                  <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
                    <Button variant="filled" size="sm" className="w-full">{t("nav.dashboard")}</Button>
                  </Link>
                )
              ) : (
                <Link href="/solutions" onClick={() => setMenuOpen(false)}>
                  <Button variant="filled" size="sm" className="w-full">{t("nav.getStarted")}</Button>
                </Link>
              )
            )}
          </div>
        </motion.div>
      )}
    </motion.header>
  );
}
