"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

interface Stats {
  clients: number;
  activeTasks: number;
  myTasks: number;
  myDone: number;
  unreadAdmin: number;
  unreadClients: number;
}

interface RecentTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  source: "client" | "personal";
  client_name?: string | null;
}

const STATUS_COLOR: Record<string, string> = {
  todo:        "text-text-muted border-bg-border",
  in_progress: "text-cyan-primary border-cyan-primary/30",
  review:      "text-orange-400 border-orange-400/30",
  done:        "text-green-400 border-green-400/30",
};
const PRIORITY_COLOR: Record<string, string> = {
  high:   "text-red-400",
  medium: "text-yellow-400",
  low:    "text-text-muted",
};

export default function DeveloperOverviewPage() {
  const t = useT();
  const [stats,   setStats]   = useState<Stats | null>(null);
  const [tasks,   setTasks]   = useState<RecentTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/developer/clients").then(r => r.json()),
      fetch("/api/developer/client-tasks").then(r => r.json()),
      fetch("/api/developer/tasks").then(r => r.json()),
      fetch("/api/developer/admin-chat").then(r => r.json()),
    ]).then(([clients, clientTasks, myTasks, adminMsgs]) => {
      const clientArr = Array.isArray(clients)     ? clients     : [];
      const ctArr     = Array.isArray(clientTasks) ? clientTasks : [];
      const mtArr     = Array.isArray(myTasks)     ? myTasks     : [];
      const adminArr  = Array.isArray(adminMsgs)   ? adminMsgs   : [];

      const unreadAdmin   = adminArr.filter((m: { sender_role: string; read_at: string | null }) => m.sender_role === "admin" && !m.read_at).length;
      const unreadClients = clientArr.reduce((s: number, c: { unread: number }) => s + (c.unread ?? 0), 0);

      setStats({
        clients:       clientArr.length,
        activeTasks:   ctArr.filter((tk: { status: string }) => tk.status === "in_progress").length,
        myTasks:       mtArr.length,
        myDone:        mtArr.filter((tk: { status: string }) => tk.status === "done").length,
        unreadAdmin,
        unreadClients,
      });

      const combined: RecentTask[] = [
        ...ctArr.slice(0, 4).map((tk: { id: string; title: string; status: string; priority: string; due_date: string | null; profiles?: { full_name?: string | null; email?: string } | null }) => ({
          id: tk.id, title: tk.title, status: tk.status, priority: tk.priority,
          due_date: tk.due_date, source: "client" as const,
          client_name: tk.profiles?.full_name ?? tk.profiles?.email ?? null,
        })),
        ...mtArr.slice(0, 4).map((tk: { id: string; title: string; status: string; priority: string; due_date: string | null }) => ({
          id: tk.id, title: tk.title, status: tk.status, priority: tk.priority,
          due_date: tk.due_date, source: "personal" as const,
        })),
      ].slice(0, 6);

      setTasks(combined);
      setLoading(false);
    }).catch((e: Error) => {
      setLoadError(e.message || "Failed to load overview");
      setLoading(false);
    });
  }, []);

  return (
    <div className="p-8 max-w-5xl">
      <div className="pt-2 pb-8">
        <BracketLabel variant="cyan">{t("developer.badge")}</BracketLabel>
        <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
          {t("developer.overview")}
        </h1>
      </div>

      {loadError && !loading && (
        <div className="mb-6 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {/* KPI cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {[
              { label: t("developer.kpi.assignedClients"),   value: stats?.clients ?? 0,       color: "text-cyan-primary", href: "/developer/clients"     },
              { label: t("developer.kpi.activeClientTasks"), value: stats?.activeTasks ?? 0,   color: "text-violet-400",   href: "/developer/clients"     },
              { label: t("developer.kpi.myTasks"),           value: stats?.myTasks ?? 0,        color: "text-text-primary", href: "/developer/tasks"       },
              { label: t("developer.kpi.completed"),         value: stats?.myDone ?? 0,         color: "text-green-400",    href: "/developer/tasks"       },
              { label: t("developer.kpi.unreadClients"),     value: stats?.unreadClients ?? 0,  color: stats?.unreadClients ? "text-orange-400" : "text-text-primary", href: "/developer/clients"    },
              { label: t("developer.kpi.unreadAdmin"),       value: stats?.unreadAdmin ?? 0,    color: stats?.unreadAdmin   ? "text-red-400"    : "text-text-primary", href: "/developer/admin-chat" },
            ].map(({ label, value, color, href }) => (
              <Link key={label} href={href}
                className="group p-5 bg-bg-card border border-bg-border hover:border-violet-400/30 transition-colors relative overflow-hidden"
              >
                <div className="absolute inset-x-0 bottom-0 h-px bg-violet-400/0 group-hover:bg-violet-400/30 transition-all" />
                <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-2">{label}</div>
                <div className={`font-display text-3xl font-black ${color}`}>{value}</div>
              </Link>
            ))}
          </div>

          {/* Recent tasks */}
          {tasks.length > 0 && (
            <section>
              <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-3">{t("developer.recentTasks")}</div>
              <div className="flex flex-col gap-2">
                {tasks.map(tk => {
                  const overdue = tk.due_date && new Date(tk.due_date) < new Date() && tk.status !== "done";
                  return (
                    <div key={tk.id} className="flex items-center gap-3 p-3 bg-bg-card border border-bg-border">
                      <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${STATUS_COLOR[tk.status] ?? STATUS_COLOR.todo}`}>
                        {tk.status.replace("_", " ")}
                      </span>
                      <span className="flex-1 font-body text-sm text-text-primary truncate">{tk.title}</span>
                      {tk.client_name && (
                        <span className="font-mono text-[9px] text-cyan-primary/70 shrink-0 hidden sm:block truncate max-w-28">
                          {tk.client_name}
                        </span>
                      )}
                      <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${
                        tk.source === "client" ? "border-cyan-primary/20 text-cyan-primary/60" : "border-violet-400/20 text-violet-400/60"
                      }`}>
                        {tk.source}
                      </span>
                      {tk.due_date && (
                        <span className={`font-mono text-[8px] shrink-0 hidden sm:block ${overdue ? "text-red-400" : "text-text-muted"}`}>
                          {overdue ? t("developer.overdue") : new Date(tk.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      )}
                      <span className={`font-mono text-[8px] shrink-0 ${PRIORITY_COLOR[tk.priority]}`}>
                        {tk.priority}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Quick links */}
          <section>
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-3">{t("developer.quickAccess")}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { href: "/developer/clients",    label: t("developer.links.clientChats"), icon: "◑", color: "text-cyan-primary"  },
                { href: "/developer/tasks",      label: t("developer.links.myTasks"),     icon: "◫", color: "text-violet-400"    },
                { href: "/developer/admin-chat", label: t("developer.links.adminChat"),   icon: "◉", color: "text-orange-400"    },
                { href: "/developer/profile",    label: t("developer.links.myProfile"),   icon: "◌", color: "text-text-secondary" },
              ].map(({ href, label, icon, color }) => (
                <Link key={href} href={href}
                  className="flex items-center gap-3 p-4 bg-bg-surface border border-bg-border hover:border-violet-400/30 transition-colors group"
                >
                  <span className={`text-base ${color}`}>{icon}</span>
                  <span className="font-mono text-xs text-text-secondary group-hover:text-text-primary transition-colors">{label}</span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
