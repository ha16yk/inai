"use client";
import { createClient } from "@/lib/supabase/client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { useAuth } from "@/lib/hooks/useAuth";
import { BracketLabel } from "@/components/ui/BracketLabel";
// signOut moved to Profile page — sidebar only shows navigation

const NAV = [
  { label: "Overview",          href: "/dashboard",           icon: "◈" },
  { label: "Solutions & Work",  href: "/dashboard/solutions", icon: "◇" },
  { label: "My Tasks",          href: "/dashboard/tasks",     icon: "◻" },
  { label: "Billing",           href: "/dashboard/billing",   icon: "◎" },
  { label: "Chat",              href: "/dashboard/chat",      icon: "◑", badge: "chat" },
  { label: "Referrals",         href: "/dashboard/referrals", icon: "◐" },
  { label: "Profile",           href: "/dashboard/profile",   icon: "◌" },
];

export function DashboardSidebar() {
  const pathname  = usePathname();
  const { user, role } = useAuth();
  const [unread,  setUnread]  = useState(0);
  const [open,    setOpen]    = useState(false);

  // Fetch unread notification count
  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("client_id", user.id)
      .eq("is_read", false)
      .then(({ count }) => setUnread(count ?? 0));

    // Realtime: update badge when new notifications arrive
    const channel = supabase
      .channel(`notif_badge:${user.id}`)
      .on(
        "postgres_changes" as const,
        { event: "INSERT", schema: "public", table: "notifications", filter: `client_id=eq.${user.id}` },
        () => setUnread((n) => n + 1),
      )
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [user]);

  // Close mobile menu on any navigation
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-bg-border">
        <Link
          href="/"
          className="font-display text-lg font-black tracking-[0.25em] text-text-primary uppercase hover:text-cyan-primary transition-colors duration-200"
        >
          INAI
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-6 flex flex-col gap-1 px-3">
        {NAV.map(({ label, href, icon, badge }) => {
          const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
          const showBadge = badge === "chat" && unread > 0;
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex items-center gap-3 px-3 py-3 min-h-[44px] transition-colors duration-150 relative",
                active
                  ? "bg-cyan-primary/10 text-cyan-primary"
                  : "text-text-secondary hover:text-text-primary hover:bg-bg-card",
              )}
            >
              <span className="text-sm">{icon}</span>
              <span className="font-mono text-xs tracking-wide flex-1">{label}</span>
              {showBadge && (
                <span className="size-4 rounded-full bg-cyan-primary text-bg-base font-mono text-[8px] font-black flex items-center justify-center shrink-0">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User */}
      <div className="border-t border-bg-border p-4 flex flex-col gap-3">
        {user && (
          <div className="flex flex-col gap-1">
            <BracketLabel variant="default" className="text-[9px]">{role ? role.charAt(0).toUpperCase() + role.slice(1) : "Client"}</BracketLabel>
            <span className="font-mono text-[10px] text-text-muted truncate tracking-wide">
              {user.email}
            </span>
          </div>
        )}
        <Link
          href="/"
          className="font-mono text-[10px] tracking-widest uppercase text-text-muted hover:text-text-primary transition-colors flex items-center gap-1.5"
        >
          ← Back to Site
        </Link>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile hamburger button */}
      <button
        onClick={() => setOpen(true)}
        className="md:hidden fixed top-3 left-3 z-50 min-h-[44px] min-w-[44px] flex items-center justify-center bg-bg-surface border border-bg-border"
        aria-label="Open menu"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <rect y="2" width="18" height="1.5" rx="0.75" fill="currentColor" className="text-text-primary" />
          <rect y="8.25" width="18" height="1.5" rx="0.75" fill="currentColor" className="text-text-primary" />
          <rect y="14.5" width="18" height="1.5" rx="0.75" fill="currentColor" className="text-text-primary" />
        </svg>
      </button>

      {/* Mobile overlay */}
      {open && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-bg-base/80 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Mobile drawer */}
      <aside
        className={clsx(
          "md:hidden fixed inset-y-0 left-0 z-50 w-64 bg-bg-surface border-r border-bg-border flex flex-col transition-transform duration-200",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        {sidebarContent}
      </aside>

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-56 shrink-0 border-r border-bg-border bg-bg-surface flex-col min-h-screen">
        {sidebarContent}
      </aside>
    </>
  );
}
