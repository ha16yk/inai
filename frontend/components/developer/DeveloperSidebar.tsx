"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

function DevNavLinks({
  pathname,
  nav,
}: {
  pathname: string;
  nav: { href: string; label: string; icon: string; badge?: number }[];
}) {
  return (
    <>
      {nav.map(({ href, label, icon, badge }) => {
        const exact  = href === "/developer";
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-sm font-mono text-xs tracking-wide transition-colors duration-150 relative ${
              active
                ? "bg-violet-400/10 text-violet-400 border border-violet-400/20"
                : "text-text-secondary hover:text-text-primary hover:bg-bg-card border border-transparent"
            }`}
          >
            <span className={`text-sm ${active ? "text-violet-400" : "text-text-muted"}`}>{icon}</span>
            <span className="flex-1">{label}</span>
            {!!badge && (
              <span className="size-4 rounded-full bg-violet-400 text-bg-base font-mono text-[8px] font-black flex items-center justify-center shrink-0">
                {badge > 9 ? "9+" : badge}
              </span>
            )}
            {active && !badge && <span className="ml-auto w-1 h-1 rounded-full bg-violet-400" />}
          </Link>
        );
      })}
    </>
  );
}

export function DeveloperSidebar() {
  const t        = useT();
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [adminUnread,  setAdminUnread]  = useState(0);
  const [clientUnread, setClientUnread] = useState(0);
  const [mobileOpen,   setMobileOpen]   = useState(false);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    if (!user) return;
    const supabase = createClient();

    supabase
      .from("dev_messages")
      .select("id", { count: "exact", head: true })
      .eq("developer_id", user.id)
      .eq("sender_role", "admin")
      .is("read_at", null)
      .then(({ count }) => setAdminUnread(count ?? 0));

    // `assigned_developer_id` is a column on profiles, not on
    // support_messages, so filtering support_messages by it matched nothing
    // and this badge silently read 0. Resolve the developer's clients first,
    // then count their unread messages.
    (async () => {
      const { data: clients } = await supabase
        .from("profiles")
        .select("id")
        .eq("assigned_developer_id", user.id);
      const clientIds = (clients ?? []).map((c) => c.id);
      if (clientIds.length === 0) { setClientUnread(0); return; }
      const { count } = await supabase
        .from("support_messages")
        .select("id", { count: "exact", head: true })
        .in("client_id", clientIds)
        .eq("role", "client")
        .is("read_at", null);
      setClientUnread(count ?? 0);
    })();

    const channel = supabase
      .channel(`dev_sidebar:${user.id}`)
      .on("postgres_changes" as const, {
        event: "INSERT", schema: "public", table: "dev_messages",
        filter: `developer_id=eq.${user.id}`,
      }, (payload: { new: { sender_role: string } }) => {
        if (payload.new.sender_role === "admin") setAdminUnread(n => n + 1);
      })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [user]);

  const nav = [
    { href: "/developer",            label: t("developer.nav.overview"),   icon: "◈" },
    { href: "/developer/projects",   label: t("developer.nav.projects"),   icon: "◉" },
    { href: "/developer/clients",    label: t("developer.nav.clients"),    icon: "◑", badge: clientUnread },
    { href: "/developer/tasks",      label: t("developer.nav.tasks"),      icon: "◫" },
    { href: "/developer/admin-chat", label: t("developer.nav.adminChat"),  icon: "◉", badge: adminUnread },
    { href: "/developer/profile",    label: t("developer.nav.profile"),    icon: "◌" },
  ];

  const bottomSection = (
    <div className="border-t border-bg-border p-3 flex flex-col gap-1">
      <div className="flex items-center justify-between px-3 py-1">
        <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Theme</span>
        <ThemeToggle />
      </div>
      {user && (
        <div className="px-3 py-1 mb-1">
          <div className="font-mono text-[9px] text-violet-400 tracking-widest uppercase">{t("developer.role")}</div>
          <div className="font-mono text-[10px] text-text-muted truncate mt-0.5">{user.email}</div>
        </div>
      )}
      <button
        onClick={() => void signOut()}
        className="flex items-center gap-2 px-3 py-2 font-mono text-[10px] text-text-muted hover:text-red-400 tracking-widest uppercase transition-colors rounded-sm hover:bg-bg-card text-left"
      >
        {t("common.signOut")}
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-52 shrink-0 border-r border-bg-border bg-bg-surface flex-col h-screen sticky top-0">
        <div className="h-14 flex items-center px-5 border-b border-bg-border gap-2.5">
          <span className="font-display text-sm font-black tracking-[0.2em] text-text-primary uppercase">INAI</span>
          <span className="font-mono text-[8px] text-violet-400 border border-violet-400/30 px-1.5 py-0.5 tracking-widest">{t("developer.badge")}</span>
        </div>
        <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2 overflow-y-auto">
          <DevNavLinks pathname={pathname} nav={nav} />
        </nav>
        {bottomSection}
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

      {mobileOpen && (
        <>
          <div onClick={() => setMobileOpen(false)} className="md:hidden fixed inset-0 z-40 bg-black/60" />
          <aside className="md:hidden fixed left-0 top-0 h-full w-64 z-50 bg-bg-surface border-r border-bg-border flex flex-col">
            <div className="h-14 flex items-center px-5 border-b border-bg-border gap-2.5 shrink-0">
              <span className="font-display text-sm font-black tracking-[0.2em] text-text-primary uppercase">INAI</span>
              <span className="font-mono text-[8px] text-violet-400 border border-violet-400/30 px-1.5 py-0.5 tracking-widest">{t("developer.badge")}</span>
              <button
                onClick={() => setMobileOpen(false)}
                className="ml-auto text-text-muted hover:text-text-primary font-mono text-lg leading-none"
                aria-label="Close navigation"
              >×</button>
            </div>
            <nav className="flex-1 py-3 flex flex-col gap-0.5 px-2 overflow-y-auto">
              <DevNavLinks pathname={pathname} nav={nav} />
            </nav>
            {bottomSection}
          </aside>
        </>
      )}
    </>
  );
}
