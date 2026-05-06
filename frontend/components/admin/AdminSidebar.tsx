"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

function NavIcon({ d }: { d: "dashboard" | "leads" | "solutions" | "billing" | "analytics" | "developers" | "tokens" | "track" | "insights" | "errors" }) {
  const icons: Record<string, React.ReactNode> = {
    dashboard: <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="1" width="5" height="5" rx="0.5" /><rect x="8" y="1" width="5" height="5" rx="0.5" /><rect x="1" y="8" width="5" height="5" rx="0.5" /><rect x="8" y="8" width="5" height="5" rx="0.5" /></svg>,
    leads:      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="4.5" r="2.5" /><path d="M1.5 12c0-2.485 2.462-4.5 5.5-4.5s5.5 2.015 5.5 4.5" strokeLinecap="round" /></svg>,
    solutions:  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M7 1L13 4.5V9.5L7 13L1 9.5V4.5L7 1Z" /><circle cx="7" cy="7" r="1.5" /></svg>,
    billing:    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="3" width="12" height="8" rx="1" /><path d="M1 6h12" /><path d="M3.5 9h3" strokeLinecap="round" /></svg>,
    analytics:  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M1.5 12L4.5 7.5L7 9.5L10 4.5L12.5 7" strokeLinecap="round" strokeLinejoin="round" /><line x1="1" y1="12.5" x2="13" y2="12.5" /></svg>,
    developers: <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="5" cy="4" r="2" /><circle cx="10" cy="4" r="2" /><path d="M1 12c0-2 1.8-3.5 4-3.5s4 1.5 4 3.5" strokeLinecap="round" /><path d="M10 8.5c1.5 0 3 1 3 3" strokeLinecap="round" /></svg>,
    tokens:     <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><ellipse cx="7" cy="4" rx="4.5" ry="2" /><path d="M2.5 4v3c0 1.1 2.015 2 4.5 2s4.5-.9 4.5-2V4" /><path d="M2.5 7v3c0 1.1 2.015 2 4.5 2s4.5-.9 4.5-2V7" /></svg>,
    track:      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="7" r="5.5" /><circle cx="7" cy="7" r="2.5" /><line x1="7" y1="1" x2="7" y2="1.5" strokeLinecap="round" /><line x1="7" y1="12.5" x2="7" y2="13" strokeLinecap="round" /><line x1="1" y1="7" x2="1.5" y2="7" strokeLinecap="round" /><line x1="12.5" y1="7" x2="13" y2="7" strokeLinecap="round" /></svg>,
    insights:   <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="7" r="5.5" /><path d="M4.5 9.5C5 8 5.5 6.5 7 6C8.5 5.5 9 7 9.5 8" strokeLinecap="round" /><circle cx="7" cy="4.5" r="0.75" fill="currentColor" stroke="none" /></svg>,
    errors:     <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M7 1L13 12H1L7 1Z" strokeLinejoin="round" /><line x1="7" y1="5.5" x2="7" y2="8.5" strokeLinecap="round" /><circle cx="7" cy="10.5" r="0.5" fill="currentColor" stroke="none" /></svg>,
  };
  return <>{icons[d]}</>;
}

function AdminNavLinks({ pathname, errorCount }: { pathname: string; errorCount: number }) {
  const t = useT();

  const NAV = [
    { href: "/admin",            key: "dashboard",  exact: true, badge: false },
    { href: "/admin/leads",      key: "leads",      exact: false, badge: false },
    { href: "/admin/solutions",  key: "solutions",  exact: false, badge: false },
    { href: "/admin/billing",    key: "billing",    exact: false, badge: false },
    { href: "/admin/analytics",  key: "analytics",  exact: false, badge: false },
    { href: "/admin/developers", key: "developers", exact: false, badge: false },
    { href: "/admin/tokens",     key: "tokens",     exact: false, badge: false },
    { href: "/admin/track",      key: "track",      exact: false, badge: false },
    { href: "/admin/insights",   key: "insights",   exact: false, badge: false },
    { href: "/admin/errors",     key: "errors",     exact: false, badge: true  },
  ] as const;

  return (
    <>
      {NAV.map(({ href, key, exact, badge }) => {
        const active     = exact ? pathname === href : pathname.startsWith(href);
        const showBadge  = badge && errorCount > 0;
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-sm font-mono text-xs tracking-wide transition-colors duration-150 ${
              active
                ? "bg-cyan-primary/10 text-cyan-primary border border-cyan-primary/20"
                : "text-text-secondary hover:text-text-primary hover:bg-bg-card border border-transparent"
            }`}
          >
            <span className={active ? "text-cyan-primary" : "text-text-muted"}>
              <NavIcon d={key} />
            </span>
            {t(`admin.nav.${key}`)}
            {showBadge ? (
              <span className="ml-auto size-4 rounded-full bg-red-500 flex items-center justify-center font-mono text-[8px] text-white font-black">
                {errorCount > 9 ? "9+" : errorCount}
              </span>
            ) : active ? (
              <span className="ml-auto w-1 h-1 rounded-full bg-cyan-primary" />
            ) : null}
          </Link>
        );
      })}
    </>
  );
}

export function AdminSidebar() {
  const t        = useT();
  const pathname = usePathname();
  const router   = useRouter();
  const { signOut } = useAuth();
  const [errorCount,  setErrorCount]  = useState(0);
  const [mobileOpen,  setMobileOpen]  = useState(false);
  const [signingOut,  setSigningOut]  = useState(false);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    fetch("/api/admin/errors/count")
      .then(r => r.ok ? r.json() as Promise<{ count: number }> : Promise.resolve({ count: 0 }))
      .then(d => setErrorCount(d.count ?? 0))
      .catch(() => {});
  }, [pathname]);

  const bottomLinks = (
    <div className="border-t border-bg-border p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between px-3 py-1">
        <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Theme</span>
        <ThemeToggle />
      </div>
      <Link
        href="/"
        className="flex items-center gap-2 px-3 py-2 font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors rounded-sm hover:bg-bg-card"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M6 1L2 5L6 9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t("common.backToSite")}
      </Link>
      <button
        onClick={async () => {
          setSigningOut(true);
          await signOut();
          router.push("/");
        }}
        disabled={signingOut}
        className="flex items-center gap-2 px-3 py-2 font-mono text-[10px] text-text-muted hover:text-red-400 tracking-widest uppercase transition-colors rounded-sm hover:bg-bg-card text-left disabled:opacity-50"
      >
        {signingOut ? t("common.signingOut") : t("common.signOut")}
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-52 shrink-0 border-r border-bg-border bg-bg-surface flex-col h-screen sticky top-0">
        <div className="h-14 flex items-center px-5 border-b border-bg-border gap-2.5">
          <span className="font-display text-sm font-black tracking-[0.2em] text-text-primary uppercase">INAI</span>
          <span className="font-mono text-[8px] text-orange-400 border border-orange-400/30 px-1.5 py-0.5 tracking-widest">{t("admin.badge")}</span>
        </div>
        <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2 overflow-y-auto">
          <AdminNavLinks pathname={pathname} errorCount={errorCount} />
        </nav>
        {bottomLinks}
      </aside>

      {/* Mobile hamburger */}
      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-3 left-3 z-40 w-9 h-9 flex items-center justify-center bg-bg-surface border border-bg-border"
        aria-label="Open navigation"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
          <line x1="2" y1="4" x2="14" y2="4" strokeLinecap="round" />
          <line x1="2" y1="8" x2="14" y2="8" strokeLinecap="round" />
          <line x1="2" y1="12" x2="14" y2="12" strokeLinecap="round" />
        </svg>
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <>
          <div onClick={() => setMobileOpen(false)} className="md:hidden fixed inset-0 z-40 bg-black/60" />
          <aside className="md:hidden fixed left-0 top-0 h-full w-64 z-50 bg-bg-surface border-r border-bg-border flex flex-col">
            <div className="h-14 flex items-center px-5 border-b border-bg-border gap-2.5 shrink-0">
              <span className="font-display text-sm font-black tracking-[0.2em] text-text-primary uppercase">INAI</span>
              <span className="font-mono text-[8px] text-orange-400 border border-orange-400/30 px-1.5 py-0.5 tracking-widest">{t("admin.badge")}</span>
              <button
                onClick={() => setMobileOpen(false)}
                className="ml-auto text-text-muted hover:text-text-primary font-mono text-lg leading-none"
                aria-label="Close navigation"
              >×</button>
            </div>
            <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2 overflow-y-auto">
              <AdminNavLinks pathname={pathname} errorCount={errorCount} />
            </nav>
            {bottomLinks}
          </aside>
        </>
      )}
    </>
  );
}
