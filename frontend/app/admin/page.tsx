"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";

interface Lead {
  id: string;
  name: string;
  email: string;
  company: string | null;
  status: string;
  qualification_score: number | null;
  created_at: string;
}

interface DashboardData {
  total_leads: number;
  total_projects: number;
  new_leads: number;
  converted_leads: number;
  total_solutions: number;
  total_clients: number;
  recent_leads: Lead[];
}

const STATUS_COLORS: Record<string, string> = {
  new:       "text-text-muted border-bg-border",
  contacted: "text-blue-400 border-blue-400/30",
  qualified: "text-yellow-400 border-yellow-400/30",
  converted: "text-cyan-primary border-cyan-primary/30",
};

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function AdminDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((d) => {
        if (d?.error) { setError(d.error); return; }
        setData(d as DashboardData);
      })
      .catch(() => setError("Failed to load"));
  }, []);

  const kpis = data
    ? [
        { label: "Total Leads",    value: data.total_leads,     color: "#00d4d0", href: "/admin/clients" },
        { label: "New (Unread)",   value: data.new_leads,       color: "#f59e0b", href: "/admin/clients?status=new" },
        { label: "Converted",      value: data.converted_leads, color: "#34d399", href: "/admin/clients?status=converted" },
        { label: "Solutions",      value: data.total_solutions, color: "#a855f7", href: "/admin/solutions" },
        { label: "Active Projects", value: data.total_projects, color: "#60a5fa", href: "/admin/tasks" },
      ]
    : [];

  if (error) {
    return (
      <div className="p-8 flex flex-col gap-4">
        <div className="border border-red-500/30 bg-red-500/5 p-6 flex flex-col gap-2 max-w-md">
          <span className="font-mono text-xs text-red-400 uppercase tracking-widest">Access Denied</span>
          <p className="font-body text-sm text-text-secondary">{error}</p>
          <p className="font-mono text-[10px] text-text-muted mt-2">
            Your account needs <span className="text-text-secondary">role = &quot;admin&quot;</span> in the profiles table.
            Set it in Supabase Studio → Table Editor → profiles.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-6xl flex flex-col gap-6 md:gap-8">
      {/* Header */}
      <div className="pt-2 flex items-center justify-between">
        <div>
          <BracketLabel variant="default">Admin</BracketLabel>
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
            Platform Overview
          </h1>
        </div>
        <span className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
        </span>
      </div>

      {/* KPI cards */}
      {!data ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {kpis.map(({ label, value, color, href }) => (
            <div key={label}>
              <Link
                href={href}
                className="group block p-6 bg-bg-card border border-bg-border hover:border-opacity-60 transition-colors duration-200 relative overflow-hidden"
              >
                <div
                  className="absolute inset-x-0 bottom-0 h-px opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                  style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
                />
                <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase block mb-3">
                  {label}
                </span>
                <span className="font-mono text-4xl font-black tabular-nums" style={{ color }}>
                  {value}
                </span>
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* Bottom row: recent leads + quick actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent leads */}
        <div className="lg:col-span-2 border border-bg-border bg-bg-card flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-bg-border">
            <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              Recent Leads
            </span>
            <Link
              href="/admin/clients"
              className="font-mono text-[10px] text-cyan-primary hover:text-text-primary tracking-widest uppercase transition-colors"
            >
              View all →
            </Link>
          </div>
          <div className="flex flex-col divide-y divide-bg-border/50">
            {!data ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="px-5 py-3 h-12 animate-pulse bg-bg-base/50" />
              ))
            ) : (data.recent_leads ?? []).length === 0 ? (
              <div className="px-5 py-8 text-center font-mono text-xs text-text-muted">
                No leads yet. They will appear here after someone submits the demo form.
              </div>
            ) : (
              (data.recent_leads ?? []).map((lead) => (
                <div key={lead.id} className="flex items-center gap-3 px-5 py-3 hover:bg-bg-base transition-colors">
                  <div className="size-7 rounded-full bg-bg-border flex items-center justify-center shrink-0">
                    <span className="font-mono text-[10px] text-text-muted uppercase">
                      {lead.name.charAt(0)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-body text-xs text-text-primary truncate">{lead.name}</p>
                    <p className="font-mono text-[10px] text-text-muted truncate">{lead.email}</p>
                  </div>
                  {lead.company && (
                    <span className="font-mono text-[9px] text-text-muted hidden sm:block truncate max-w-24">
                      {lead.company}
                    </span>
                  )}
                  <span
                    className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border shrink-0 ${
                      STATUS_COLORS[lead.status] ?? STATUS_COLORS.new
                    }`}
                  >
                    {lead.status}
                  </span>
                  <span className="font-mono text-[9px] text-text-muted shrink-0 w-14 text-right">
                    {timeAgo(lead.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Quick actions */}
        <div className="border border-bg-border bg-bg-card flex flex-col">
          <div className="px-5 py-4 border-b border-bg-border">
            <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              Quick Actions
            </span>
          </div>
          <div className="flex flex-col p-3 gap-2">
            {[
              { label: "View Lead Pipeline",    href: "/admin/clients",   color: "#00d4d0" },
              { label: "Manage Solutions",       href: "/admin/solutions", color: "#a855f7" },
              { label: "Open Kanban",            href: "/admin/tasks",     color: "#facc15" },
              { label: "Analytics",              href: "/admin/analytics", color: "#34d399" },
              { label: "Public Site",            href: "/",               color: "#6b7280" },
            ].map(({ label, href, color }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 px-3 py-2.5 hover:bg-bg-base transition-colors group rounded-sm"
              >
                <span
                  className="size-1.5 rounded-full shrink-0"
                  style={{ background: color }}
                />
                <span className="font-mono text-xs text-text-secondary group-hover:text-text-primary transition-colors">
                  {label}
                </span>
                <span className="ml-auto font-mono text-[10px] text-text-muted group-hover:text-text-secondary transition-colors">
                  →
                </span>
              </Link>
            ))}
          </div>

          {/* Conversion rate mini-stat */}
          {data && (
            <div className="mt-auto p-4 border-t border-bg-border">
              <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase block mb-2">
                Conversion Rate
              </span>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-1.5 bg-bg-border rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-primary rounded-full"
                    style={{
                      width: data.total_leads > 0
                        ? `${Math.round((data.converted_leads / data.total_leads) * 100)}%`
                        : "0%",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
                <span className="font-mono text-xs text-cyan-primary tabular-nums">
                  {data.total_leads > 0
                    ? `${Math.round((data.converted_leads / data.total_leads) * 100)}%`
                    : "—"}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
