"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n";

// ── Analytics types ───────────────────────────────────────────────────────────
interface DailyPoint  { date: string; pageviews: number; sessions: number; }
interface TopPage     { page: string; views: number; }
interface TopEvent    { event: string; count: number; }
interface DeviceSplit { device: string; count: number; pct: number; }
interface TrafficSrc  { source: string; count: number; }
interface FunnelStep  { step: string; count: number; }
interface Country     { country: string; count: number; }
interface Browser     { browser: string; count: number; }
interface SessionEvt  { event: string; page: string; at: string; }
interface Session {
  session_id: string; visitor_id: string; user_id: string | null;
  device: string | null; country: string | null; browser: string | null;
  started_at: string; events: SessionEvt[];
}
interface TrackData {
  daily_overview: DailyPoint[]; top_pages: TopPage[]; top_events: TopEvent[];
  device_split: DeviceSplit[]; traffic_sources: TrafficSrc[]; recent_sessions: Session[];
  funnel: FunnelStep[]; countries: Country[]; browsers: Browser[];
}

// ── Live types ────────────────────────────────────────────────────────────────
interface LiveSession {
  session_id: string;
  visitor_id: string;
  user_id: string | null;
  current_page: string;
  device: string | null;
  country: string | null;
  browser: string | null;
  last_event: string;
  last_seen: string;
  first_seen: string;
  event_count: number;
  pages_visited: string[];
  user: { email: string; full_name: string | null; role: string } | null;
}
interface FeedEvent {
  id: string;
  session_id: string;
  event: string;
  page: string;
  device: string | null;
  country: string | null;
  user_id: string | null;
  created_at: string;
}
interface LiveData {
  sessions: LiveSession[];
  feed: FeedEvent[];
  count: number;
}

// ── User types ────────────────────────────────────────────────────────────────
interface UserRow {
  id: string; email: string; full_name: string | null; company_name: string | null;
  role: string; created_at: string; last_sign_in: string | null;
  last_seen: { at: string; page: string } | null; sessions_90d: number;
  banned: boolean; email_confirmed: boolean; provider: string;
}
interface UserDetail extends UserRow {
  industry: string | null; phone: string | null; referral_code: string | null;
  notes: { note: string; created_at: string }[];
  activity: { event: string; page: string; device: string | null; browser: string | null; country: string | null; created_at: string }[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
function shortPage(p: string) { return p.length > 40 ? p.slice(0, 38) + "…" : p; }
function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function durStr(first: string, last: string) {
  const s = Math.round((new Date(last).getTime() - new Date(first).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

// ── Shared UI ─────────────────────────────────────────────────────────────────
function Sparkline({ data, color = "#00d4d0" }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => {
    const x = 2 + (i / (data.length - 1)) * 116;
    const y = 30 - 2 - ((v / max) * 26);
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width="120" height="32" className="opacity-70">
      <polyline fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}
function BarRow({ label, value, max, color = "bg-cyan-primary" }: { label: string; value: number; max: number; color?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[10px] text-text-secondary w-28 truncate shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-bg-border rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all duration-500`} style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
      </div>
      <span className="font-mono text-[10px] text-text-muted w-8 text-right shrink-0">{value}</span>
    </div>
  );
}
function StatCard({ label, value, sub, spark, color }: { label: string; value: string | number; sub?: string; spark?: number[]; color?: string }) {
  return (
    <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-2">
      <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{label}</div>
      <div className="font-display text-2xl font-black text-text-primary tracking-tight">{value}</div>
      {sub && <div className="font-mono text-[10px] text-text-muted">{sub}</div>}
      {spark && <Sparkline data={spark} color={color} />}
    </div>
  );
}

const ROLE_STYLE: Record<string, string> = {
  admin:     "text-orange-400 border-orange-400/30 bg-orange-400/5",
  developer: "text-violet-400 border-violet-400/30 bg-violet-400/5",
  client:    "text-cyan-primary border-cyan-primary/30 bg-cyan-primary/5",
};

// ── Live Visitors Panel ───────────────────────────────────────────────────────
function LivePanel({ live }: { live: LiveData }) {
  const t = useT();
  const [expanded, setExpanded] = useState<string | null>(null);

  const sessions = live.sessions ?? [];
  const feed     = live.feed     ?? [];
  const count    = live.count    ?? 0;

  return (
    <div className="border border-green-500/20 bg-green-500/5 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-3 border-b border-green-500/15">
        <span className="size-2 rounded-full bg-green-400 animate-pulse shrink-0" />
        <span className="font-mono text-[10px] text-green-400 uppercase tracking-widest font-bold">
          {count} {count !== 1 ? t("admin.track.live.visitors") : t("admin.track.live.visitor")} {t("admin.track.live.liveNow")}
        </span>
        <span className="ml-auto font-mono text-[9px] text-text-muted">{t("admin.track.live.updatesEvery")}</span>
      </div>

      {count === 0 ? (
        <div className="px-5 py-8 text-center">
          <div className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.live.noVisitors")}</div>
          <div className="font-mono text-[9px] text-text-muted opacity-40 mt-1">{t("admin.track.live.noVisitorsHint")}</div>
        </div>
      ) : (
        <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-green-500/10">
          {/* ── Visitor list (2/3 width) */}
          <div className="md:col-span-2 divide-y divide-green-500/10 max-h-80 overflow-y-auto">
            {sessions.slice(0, 12).map(s => {
              const isOpen = expanded === s.session_id;
              const dur = durStr(s.first_seen, s.last_seen);

              return (
                <div key={s.session_id}>
                  <button
                    className="w-full flex items-center gap-3 px-5 py-3 hover:bg-green-500/5 transition-colors text-left"
                    onClick={() => setExpanded(isOpen ? null : s.session_id)}
                  >
                    <span className="size-1.5 rounded-full bg-green-400 shrink-0" />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                        {s.user ? (
                          <>
                            <span className="font-body text-sm font-semibold text-text-primary truncate">
                              {s.user.full_name ?? s.user.email}
                            </span>
                            <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${ROLE_STYLE[s.user.role] ?? ROLE_STYLE.client}`}>
                              {s.user.role}
                            </span>
                          </>
                        ) : (
                          <span className="font-mono text-[10px] text-text-muted">
                            anon · {s.session_id.slice(0, 8)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[9px] text-green-400 truncate max-w-[220px]">
                          {s.current_page || "/"}
                        </span>
                        {[s.device, s.country, s.browser].filter(Boolean).length > 0 && (
                          <span className="font-mono text-[9px] text-text-muted shrink-0">
                            {[s.device, s.country, s.browser].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right hidden sm:block">
                      <div className="font-mono text-[9px] text-text-muted">{dur}</div>
                      <div className="font-mono text-[9px] text-text-muted">{s.event_count} {t("admin.track.analytics.events2")}</div>
                    </div>
                    <span className={`font-mono text-[9px] text-text-muted transition-transform duration-150 shrink-0 ${isOpen ? "rotate-90" : ""}`}>›</span>
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-3 bg-bg-card/50 border-t border-green-500/10">
                      <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mt-2 mb-1.5">{t("admin.track.live.pagesVisited")}</div>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {s.pages_visited.map((p, i) => (
                          <span key={i} className={`font-mono text-[9px] border px-1.5 py-0.5 truncate max-w-[200px] ${p === s.current_page ? "border-green-500/40 text-green-400" : "border-bg-border text-text-muted"}`}>
                            {p || "/"}
                          </span>
                        ))}
                      </div>
                      {s.user && (
                        <div className="font-mono text-[9px] text-text-muted">{s.user.email}</div>
                      )}
                      <div className="font-mono text-[9px] text-text-muted mt-1">
                        Duration: {dur} · Last event: {s.last_event} · {timeAgo(s.last_seen)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── Live event feed (1/3 width) */}
          <div className="p-4">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-3">{t("admin.track.live.eventStream")}</div>
            <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1">
              {feed.length === 0 ? (
                <div className="font-mono text-[9px] text-text-muted opacity-60">{t("admin.track.live.noEvents")}</div>
              ) : (
                feed.slice(0, 30).map((ev, i) => (
                  <div key={ev.id ?? i} className="flex items-start gap-2">
                    <span className="font-mono text-[8px] text-text-muted shrink-0 w-10 pt-0.5 tabular-nums">
                      {timeAgo(ev.created_at)}
                    </span>
                    <span className={`font-mono text-[8px] border px-1 py-0.5 shrink-0 whitespace-nowrap ${
                      ev.event === "pageview"          ? "border-bg-border text-text-muted"
                      : ev.event.includes("form")     ? "border-yellow-500/30 text-yellow-400"
                      : ev.event === "sign_up"        ? "border-green-500/30 text-green-400"
                      : ev.event === "click"          ? "border-blue-500/30 text-blue-400"
                      :                                 "border-violet-500/30 text-violet-400"
                    }`}>
                      {ev.event}
                    </span>
                    <span className="font-mono text-[8px] text-text-secondary truncate">{ev.page || "/"}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Analytics tab
// ══════════════════════════════════════════════════════════════════════════════
function AnalyticsTab() {
  const t = useT();
  const [data, setData]            = useState<TrackData | null>(null);
  const [liveData, setLiveData]    = useState<LiveData | null>(null);
  const [loading, setLoading]      = useState(true);
  const [days, setDays]            = useState(30);
  const [activeSession, setActive] = useState<Session | null>(null);

  // Historical data — refresh every 60 s
  useEffect(() => {
    setLoading(true);
    fetch(`/api/admin/track?days=${days}`)
      .then(r => r.json()).then(d => { setData(d as TrackData); setLoading(false); })
      .catch(() => setLoading(false));
  }, [days]);

  useEffect(() => {
    const iv = setInterval(() => {
      fetch(`/api/admin/track?days=${days}`).then(r => r.json()).then(d => setData(d as TrackData));
    }, 60_000);
    return () => clearInterval(iv);
  }, [days]);

  // Live data — refresh every 5 s
  useEffect(() => {
    const fetchLive = () => {
      fetch("/api/admin/track/live")
        .then(r => r.json())
        .then(d => setLiveData(d as LiveData))
        .catch(() => {});
    };
    fetchLive();
    const iv = setInterval(fetchLive, 5_000);
    return () => clearInterval(iv);
  }, []);

  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <span className="font-mono text-xs text-text-muted animate-pulse">{t("admin.track.loading")}</span>
    </div>
  );
  if (!data) return (
    <div className="flex-1 flex items-center justify-center">
      <span className="font-mono text-xs text-red-400">{t("admin.track.failedToLoad")}</span>
    </div>
  );

  const daily   = data.daily_overview  ?? [];
  const pages   = data.top_pages       ?? [];
  const events  = data.top_events      ?? [];
  const devices = data.device_split    ?? [];
  const sources = data.traffic_sources ?? [];
  const sessions= data.recent_sessions ?? [];
  const funnel  = data.funnel          ?? [];
  const ctrs    = data.countries       ?? [];
  const brows   = data.browsers        ?? [];
  const total_v = daily.reduce((s, d) => s + d.pageviews, 0);
  const total_s = daily.reduce((s, d) => s + d.sessions, 0);
  const fmax    = funnel[0]?.count ?? 1;

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Sub-header */}
      <div className="flex items-center gap-3 px-4 md:px-8 py-3 border-b border-bg-border flex-wrap">
        <div className="flex items-center gap-1.5 border border-green-500/30 bg-green-500/10 px-3 py-2 min-h-[36px]">
          <span className="size-1.5 rounded-full bg-green-400 animate-pulse" />
          <span className="font-mono text-[10px] text-green-400 tracking-widest">{liveData?.count ?? "—"} {t("admin.track.analytics.liveNow")}</span>
        </div>
        <div className="flex border border-bg-border overflow-hidden ml-auto">
          {[7, 30, 90].map(d => (
            <button key={d} onClick={() => setDays(d)}
              className={`px-3 py-2 min-h-[36px] font-mono text-[10px] tracking-widest transition-colors ${days === d ? "bg-cyan-primary text-bg-base" : "text-text-muted hover:text-text-primary hover:bg-bg-card"}`}>
              {d}D
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 md:px-8 py-6 flex flex-col gap-6">

        {/* ── Real-time live visitors panel ────────────────────────────────── */}
        {liveData ? (
          <LivePanel live={liveData} />
        ) : (
          <div className="border border-green-500/20 bg-green-500/5 px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-green-400/40 animate-pulse" />
              <span className="font-mono text-[10px] text-green-400/60 tracking-widest">{t("admin.track.live.connecting")}</span>
            </div>
          </div>
        )}

        {/* ── Historical KPI cards ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label={t("admin.track.analytics.pageviews")} value={total_v.toLocaleString()} sub={`${t("admin.track.analytics.lastDays")} ${days} days`} spark={daily.map(d => d.pageviews)} color="#00d4d0" />
          <StatCard label={t("admin.track.analytics.sessions")}  value={total_s.toLocaleString()} sub={t("admin.track.analytics.uniqueSessions")}    spark={daily.map(d => d.sessions)}  color="#a78bfa" />
          <StatCard label={t("admin.track.analytics.liveNowStat")}  value={liveData?.count ?? 0}     sub={t("admin.track.analytics.activeInLast")} />
          <StatCard label={t("admin.track.analytics.signUps")}  value={funnel.find(f => f.step === "Signed Up")?.count ?? 0} sub={`${t("admin.track.analytics.lastDays")} ${days} days`} />
        </div>

        {/* ── Daily pageviews bar chart ─────────────────────────────────────── */}
        <div className="border border-bg-border bg-bg-surface p-4 md:p-5">
          <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-4">{t("admin.track.analytics.dailyPageviews")}</div>
          {daily.length === 0 ? (
            <div className="font-mono text-[10px] text-text-muted text-center py-8 opacity-60">{t("admin.track.analytics.noData")}</div>
          ) : (
            <div className="flex items-end gap-0.5 h-24 overflow-x-auto">
              {daily.map(pt => {
                const maxV = Math.max(...daily.map(d => d.pageviews), 1);
                const h = Math.max(2, Math.round((pt.pageviews / maxV) * 96));
                return (
                  <div key={pt.date} className="flex flex-col items-center group flex-1 min-w-[8px]">
                    <div className="w-full bg-cyan-primary/20 group-hover:bg-cyan-primary/40 transition-colors rounded-t-sm relative" style={{ height: `${h}px` }}>
                      <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-bg-card border border-bg-border px-1.5 py-0.5 font-mono text-[9px] text-text-primary whitespace-nowrap opacity-0 group-hover:opacity-100 z-10">
                        {pt.date.slice(5)}: {pt.pageviews}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── Top pages · Events · Funnel ───────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-3">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.topPages")}</div>
            {pages.length === 0
              ? <div className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.analytics.noDataShort")}</div>
              : pages.map((p, i) => <BarRow key={p.page} label={`${i + 1}. ${shortPage(p.page)}`} value={p.views} max={pages[0].views} />)}
          </div>

          <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-3">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.events")}</div>
            {events.length === 0
              ? <div className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.analytics.noDataShort")}</div>
              : events.map(e => <BarRow key={e.event} label={e.event} value={e.count} max={events[0].count} color="bg-violet-400" />)}
          </div>

          <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-3">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.funnel")}</div>
            {funnel.map((step, i) => {
              const pct = fmax > 0 ? Math.round((step.count / fmax) * 100) : 0;
              return (
                <div key={step.step} className="flex items-center gap-3">
                  <span className="font-mono text-[9px] text-text-muted w-4 shrink-0">{i + 1}</span>
                  <div className="flex-1">
                    <div className="flex justify-between mb-1">
                      <span className="font-mono text-[10px] text-text-secondary">{step.step}</span>
                      <span className="font-mono text-[10px] text-text-muted">{pct}%</span>
                    </div>
                    <div className="h-1.5 bg-bg-border rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-cyan-primary transition-all duration-700" style={{ width: `${pct}%`, opacity: 1 - i * 0.15 }} />
                    </div>
                    <div className="font-mono text-[9px] text-text-muted mt-0.5">{step.count.toLocaleString()} {t("admin.track.analytics.events2")}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Devices · Browsers · Sources + Countries ──────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-3">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.devices")}</div>
            {devices.length === 0
              ? <div className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.analytics.noDataShort")}</div>
              : devices.map(d => (
                <div key={d.device} className="flex items-center gap-3">
                  <span className="font-mono text-[10px] text-text-secondary w-16 shrink-0 capitalize">{d.device}</span>
                  <div className="flex-1 h-1.5 bg-bg-border rounded-full overflow-hidden">
                    <div className="h-full bg-orange-400 rounded-full transition-all" style={{ width: `${d.pct}%` }} />
                  </div>
                  <span className="font-mono text-[10px] text-text-muted w-8 text-right shrink-0">{d.pct}%</span>
                </div>
              ))}
          </div>

          <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-3">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.browsers")}</div>
            {brows.length === 0
              ? <div className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.analytics.noDataShort")}</div>
              : brows.map(b => <BarRow key={b.browser} label={b.browser} value={b.count} max={brows[0].count} color="bg-blue-400" />)}
          </div>

          <div className="border border-bg-border bg-bg-surface p-5 flex flex-col gap-3">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.utmSources")}</div>
            {sources.length === 0
              ? <div className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.analytics.noUtmData")}</div>
              : sources.map(s => <BarRow key={s.source} label={s.source} value={s.count} max={sources[0].count} color="bg-emerald-400" />)}
            {ctrs.length > 0 && (
              <>
                <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mt-3 pt-3 border-t border-bg-border">{t("admin.track.analytics.countries")}</div>
                {ctrs.map(c => <BarRow key={c.country} label={c.country} value={c.count} max={ctrs[0].count} color="bg-yellow-400" />)}
              </>
            )}
          </div>
        </div>

        {/* ── Recent sessions ───────────────────────────────────────────────── */}
        <div className="border border-bg-border bg-bg-surface">
          <div className="flex items-center justify-between px-5 py-3 border-b border-bg-border">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.analytics.recentSessions")}</div>
            <span className="font-mono text-[9px] text-text-muted">{sessions.length} {t("admin.track.users.sessions")}</span>
          </div>
          <div className="divide-y divide-bg-border">
            {sessions.length === 0 && (
              <div className="px-5 py-8 text-center font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.analytics.noSessionData")}</div>
            )}
            {sessions.map(s => {
              const isActive = activeSession?.session_id === s.session_id;
              return (
                <div key={s.session_id}>
                  <button
                    className="w-full flex items-center gap-4 px-5 py-3 hover:bg-bg-card transition-colors text-left"
                    onClick={() => setActive(isActive ? null : s)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-mono text-[10px] text-text-primary">{s.session_id.slice(0, 8)}…</span>
                        {s.user_id && <span className="font-mono text-[9px] text-cyan-primary border border-cyan-primary/30 px-1.5 py-0.5">auth</span>}
                      </div>
                      <div className="font-mono text-[9px] text-text-muted">{[s.device, s.browser, s.country].filter(Boolean).join(" · ")}</div>
                    </div>
                    <div className="hidden md:flex items-center gap-1 flex-1 overflow-hidden">
                      {s.events.slice(0, 4).map((ev, i) => (
                        <span key={i} className="font-mono text-[9px] text-text-muted border border-bg-border px-1.5 py-0.5 truncate max-w-[80px]">
                          {ev.event === "pageview" ? ev.page.replace(/\/$/, "") || "/" : ev.event}
                        </span>
                      ))}
                      {s.events.length > 4 && <span className="font-mono text-[9px] text-text-muted">+{s.events.length - 4}</span>}
                    </div>
                    <div className="shrink-0 font-mono text-[10px] text-text-muted">{timeAgo(s.started_at)}</div>
                    <span className={`font-mono text-[9px] text-text-muted transition-transform ${isActive ? "rotate-90" : ""}`}>›</span>
                  </button>
                  {isActive && (
                    <div className="px-5 pb-4 bg-bg-card border-t border-bg-border">
                      <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mt-3 mb-2">{t("admin.track.analytics.fullJourney")}</div>
                      <div className="flex flex-col gap-1">
                        {s.events.map((ev, i) => (
                          <div key={i} className="flex items-start gap-3">
                            <span className="font-mono text-[9px] text-text-muted w-16 shrink-0 pt-0.5">{timeAgo(ev.at)}</span>
                            <span className={`font-mono text-[9px] border px-1.5 py-0.5 shrink-0 ${ev.event === "pageview" ? "border-bg-border text-text-muted" : ev.event.includes("form") ? "border-yellow-500/30 text-yellow-400" : ev.event === "sign_up" ? "border-cyan-primary/30 text-cyan-primary" : "border-violet-500/30 text-violet-400"}`}>
                              {ev.event}
                            </span>
                            <span className="font-mono text-[9px] text-text-secondary truncate">{ev.page}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Users tab
// ══════════════════════════════════════════════════════════════════════════════
function UsersTab() {
  const t = useT();
  const [users,      setUsers]      = useState<UserRow[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [search,     setSearch]     = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "client" | "developer" | "admin">("all");
  const [selected,   setSelected]   = useState<UserDetail | null>(null);
  const [detailLoad, setDetailLoad] = useState(false);
  const [noteInput,  setNoteInput]  = useState("");
  const [saving,     setSaving]     = useState(false);
  const [actionMsg,  setActionMsg]  = useState("");
  const actionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ email: "", full_name: "", role: "client", password: "" });
  const [creating,   setCreating]   = useState(false);

  useEffect(() => {
    fetch("/api/admin/users")
      .then(async r => {
        const d = await r.json() as unknown;
        if (!r.ok) {
          setFetchError(`Error ${r.status}: ${(d as { error?: string }).error ?? "Unknown error"}`);
          setLoading(false);
          return;
        }
        setUsers(Array.isArray(d) ? (d as UserRow[]) : []);
        setLoading(false);
      })
      .catch(e => { setFetchError(String(e)); setLoading(false); });
  }, []);

  function flash(msg: string) {
    setActionMsg(msg);
    if (actionTimer.current) clearTimeout(actionTimer.current);
    actionTimer.current = setTimeout(() => setActionMsg(""), 3000);
  }

  async function openUser(id: string) {
    setDetailLoad(true);
    setSelected(null);
    const res = await fetch(`/api/admin/users/${id}`);
    const d = await res.json() as UserDetail;
    setSelected(d);
    setDetailLoad(false);
  }

  async function doAction(id: string, action: string, extra?: Record<string, unknown>) {
    setSaving(true);
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const d = await res.json() as Record<string, unknown>;
    if (res.ok) {
      setUsers(prev => prev.map(u => {
        if (u.id !== id) return u;
        if (action === "ban")      return { ...u, banned: true };
        if (action === "unban")    return { ...u, banned: false };
        if (action === "set_role") return { ...u, role: (extra?.role as string) ?? u.role };
        return u;
      }));
      if (selected?.id === id) void openUser(id);
      flash(action === "ban" ? "User banned" : action === "unban" ? "User unbanned" : action === "set_role" ? `Role set to ${extra?.role}` : "Note saved");
    } else {
      flash((d.error as string | undefined) ?? "Error");
    }
    setSaving(false);
  }

  async function addNote(id: string) {
    if (!noteInput.trim()) return;
    await doAction(id, "add_note", { note: noteInput });
    setNoteInput("");
  }

  async function createUser() {
    if (!createForm.email.trim() || creating) return;
    setCreating(true);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createForm),
    });
    const d = await res.json() as { id?: string; email?: string; role?: string; full_name?: string; created_at?: string; error?: string };
    if (res.ok && d.id) {
      setUsers(prev => [{
        id: d.id!, email: d.email ?? createForm.email,
        full_name: d.full_name ?? null, company_name: null,
        role: d.role ?? createForm.role, created_at: d.created_at ?? new Date().toISOString(),
        last_sign_in: null, last_seen: null, sessions_90d: 0,
        banned: false, email_confirmed: false, provider: "email",
      }, ...prev]);
      flash("User created");
      setShowCreate(false);
      setCreateForm({ email: "", full_name: "", role: "client", password: "" });
    } else {
      flash((d.error as string | undefined) ?? "Error creating user");
    }
    setCreating(false);
  }

  const filtered = users.filter(u => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (u.email.toLowerCase().includes(q) || (u.full_name ?? "").toLowerCase().includes(q) || (u.company_name ?? "").toLowerCase().includes(q));
    }
    return true;
  });

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* ── User list ── */}
      <div className={`flex flex-col ${selected ? "hidden md:flex md:w-[420px] shrink-0" : "flex-1"} border-r border-bg-border overflow-hidden`}>
        <div className="p-4 border-b border-bg-border flex flex-col gap-3">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t("admin.track.users.searchPlaceholder")}
            className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60 w-full"
          />
          <div className="flex gap-1 flex-wrap">
            {(["all", "client", "developer", "admin"] as const).map(r => (
              <button key={r} onClick={() => setRoleFilter(r)}
                className={`flex-1 font-mono text-[9px] tracking-widest uppercase px-2 py-2 min-h-[36px] border transition-colors ${roleFilter === r ? "bg-cyan-primary text-bg-base border-cyan-primary" : "border-bg-border text-text-muted hover:text-text-primary"}`}>
                {r}
              </button>
            ))}
          </div>
          <div className="flex justify-between items-center flex-wrap gap-2">
            <span className="font-mono text-[9px] text-text-muted">{filtered.length} {t("admin.track.users.ofUsers")} {users.length} {t("admin.track.users.users")}</span>
            <div className="flex items-center gap-2">
              {actionMsg && <span className="font-mono text-[9px] text-green-400">{actionMsg}</span>}
              <button
                onClick={() => setShowCreate(v => !v)}
                className="font-mono text-[9px] tracking-widest uppercase px-3 py-2 min-h-[36px] border border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10 transition-colors"
              >
                {t("admin.track.users.newUser")}
              </button>
            </div>
          </div>

          {/* Create user form */}
          {showCreate && (
            <div className="border border-bg-border bg-bg-card p-3 flex flex-col gap-2 mt-1">
              <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-1">{t("admin.track.users.createUser")}</div>
              <input
                value={createForm.email}
                onChange={e => setCreateForm(p => ({ ...p, email: e.target.value }))}
                placeholder={t("admin.track.users.emailPlaceholder")}
                type="email"
                autoComplete="off"
                className="bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
              />
              <input
                value={createForm.full_name}
                onChange={e => setCreateForm(p => ({ ...p, full_name: e.target.value }))}
                placeholder={t("admin.track.users.fullNamePlaceholder")}
                autoComplete="off"
                className="bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
              />
              <input
                value={createForm.password}
                onChange={e => setCreateForm(p => ({ ...p, password: e.target.value }))}
                placeholder={t("admin.track.users.passwordPlaceholder")}
                type="password"
                autoComplete="new-password"
                className="bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
              />
              <div className="flex gap-1 flex-wrap">
                {(["client", "developer", "admin"] as const).map(r => (
                  <button key={r} onClick={() => setCreateForm(p => ({ ...p, role: r }))}
                    className={`flex-1 font-mono text-[9px] px-2 py-2 min-h-[36px] border transition-colors ${createForm.role === r ? `${ROLE_STYLE[r]} cursor-default` : "border-bg-border text-text-muted hover:text-text-primary"}`}>
                    {r}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button disabled={!createForm.email.trim() || creating} onClick={() => void createUser()}
                  className="flex-1 font-mono text-[9px] uppercase tracking-widest px-3 py-2 min-h-[40px] bg-cyan-primary text-bg-base hover:bg-cyan-primary/80 transition-colors disabled:opacity-40">
                  {creating ? t("admin.track.users.creating") : t("admin.track.users.create")}
                </button>
                <button onClick={() => setShowCreate(false)}
                  className="font-mono text-[9px] uppercase tracking-widest px-3 py-2 min-h-[40px] border border-bg-border text-text-muted hover:text-text-primary transition-colors">
                  {t("admin.track.users.cancel")}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-bg-border">
          {loading && <div className="flex items-center justify-center py-12"><span className="font-mono text-xs text-text-muted animate-pulse">{t("admin.track.users.loading")}</span></div>}
          {!loading && fetchError && (
            <div className="flex flex-col items-center justify-center py-12 gap-2 px-4">
              <span className="font-mono text-xs text-red-400">{fetchError}</span>
              <span className="font-mono text-[9px] text-text-muted opacity-60">{t("admin.track.users.accessDenied")}</span>
            </div>
          )}
          {!loading && !fetchError && filtered.length === 0 && <div className="flex items-center justify-center py-12"><span className="font-mono text-[10px] text-text-muted opacity-60">{t("admin.track.users.noUsers")}</span></div>}
          {filtered.map(u => (
            <button
              key={u.id}
              onClick={() => void openUser(u.id)}
              className={`w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-bg-card transition-colors ${selected?.id === u.id ? "bg-bg-card border-l-2 border-cyan-primary" : ""}`}
            >
              <div className={`size-9 rounded-full border flex items-center justify-center font-mono text-xs font-bold shrink-0 ${u.banned ? "border-red-500/30 bg-red-500/10 text-red-400" : "border-bg-border bg-bg-surface text-text-primary"}`}>
                {(u.full_name ?? u.email)[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-body text-sm font-medium text-text-primary truncate">{u.full_name ?? u.email}</span>
                  <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${ROLE_STYLE[u.role] ?? ROLE_STYLE.client}`}>{u.role}</span>
                  {u.banned && <span className="font-mono text-[8px] border border-red-500/30 bg-red-500/10 text-red-400 px-1.5 py-0.5 shrink-0">{t("admin.track.users.banned")}</span>}
                </div>
                <div className="font-mono text-[9px] text-text-muted truncate">{u.email}</div>
                <div className="font-mono text-[9px] text-text-muted mt-0.5">
                  {u.last_seen ? `${t("admin.track.users.lastSeen")} ${timeAgo(u.last_seen.at)}` : u.last_sign_in ? `${t("admin.track.users.signedIn")} ${timeAgo(u.last_sign_in)}` : t("admin.track.users.neverSignedIn")}
                  {u.sessions_90d > 0 && ` · ${u.sessions_90d} ${t("admin.track.users.sessions")}`}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* ── Detail panel ── */}
      {(selected || detailLoad) && (
        <div className="flex-1 overflow-y-auto">
          {detailLoad && (
            <div className="flex items-center justify-center h-full">
              <span className="font-mono text-xs text-text-muted animate-pulse">{t("admin.track.users.loadingDetail")}</span>
            </div>
          )}
          {selected && (
            <div className="p-4 md:p-6 flex flex-col gap-6">
              <button onClick={() => setSelected(null)} className="md:hidden font-mono text-[10px] text-text-muted hover:text-text-primary flex items-center gap-1 min-h-[36px] self-start">
                {t("admin.track.users.backToUsers")}
              </button>

              <div className="flex items-start gap-4">
                <div className={`size-14 rounded-full border-2 flex items-center justify-center font-display text-xl font-black shrink-0 ${selected.banned ? "border-red-500/50 bg-red-500/10 text-red-400" : "border-cyan-primary/30 bg-cyan-primary/10 text-cyan-primary"}`}>
                  {(selected.full_name ?? selected.email)[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-lg font-black text-text-primary">{selected.full_name ?? "—"}</h2>
                    <span className={`font-mono text-[9px] border px-1.5 py-0.5 ${ROLE_STYLE[selected.role] ?? ROLE_STYLE.client}`}>{selected.role}</span>
                    {selected.banned && <span className="font-mono text-[9px] border border-red-500/30 bg-red-500/10 text-red-400 px-1.5 py-0.5">{t("admin.track.users.banned")}</span>}
                  </div>
                  <div className="font-mono text-[10px] text-text-muted mt-0.5">{selected.email}</div>
                  {selected.company_name && <div className="font-mono text-[10px] text-text-muted">{selected.company_name} {selected.industry ? `· ${selected.industry}` : ""}</div>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  [t("admin.track.users.joined"),        fmtDate(selected.created_at)],
                  [t("admin.track.users.lastSignIn"),    fmtDate(selected.last_sign_in)],
                  [t("admin.track.users.provider"),      selected.provider],
                  [t("admin.track.users.emailConfirmed"), selected.email_confirmed ? t("admin.track.users.yes") : t("admin.track.users.no")],
                  [t("admin.track.users.phone"),         selected.phone ?? "—"],
                  [t("admin.track.users.referralCode"),  selected.referral_code ?? "—"],
                ].map(([k, v]) => (
                  <div key={k} className="border border-bg-border bg-bg-surface px-3 py-2">
                    <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{k}</div>
                    <div className="font-mono text-[10px] text-text-primary mt-0.5">{v}</div>
                  </div>
                ))}
              </div>

              <div className="border border-bg-border bg-bg-surface p-4 flex flex-col gap-4">
                <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.users.actions")}</div>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-[10px] text-text-secondary w-16 shrink-0">{t("admin.track.users.role")}</span>
                  <div className="flex gap-1 flex-wrap">
                    {(["client", "developer", "admin"] as const).map(r => (
                      <button key={r} disabled={saving || selected.role === r}
                        onClick={() => void doAction(selected.id, "set_role", { role: r })}
                        className={`font-mono text-[9px] px-3 py-2 min-h-[36px] border transition-colors disabled:opacity-40 ${selected.role === r ? `${ROLE_STYLE[r]} cursor-default` : "border-bg-border text-text-muted hover:text-text-primary hover:border-text-muted"}`}>
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-[10px] text-text-secondary w-16 shrink-0">{t("admin.track.users.access")}</span>
                  {selected.banned ? (
                    <button disabled={saving} onClick={() => void doAction(selected.id, "unban")}
                      className="font-mono text-[9px] px-3 py-2 min-h-[36px] border border-green-500/30 text-green-400 hover:bg-green-500/10 transition-colors disabled:opacity-40">
                      {t("admin.track.users.unbanUser")}
                    </button>
                  ) : (
                    <button disabled={saving} onClick={() => void doAction(selected.id, "ban")}
                      className="font-mono text-[9px] px-3 py-2 min-h-[36px] border border-red-500/30 text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-40">
                      {t("admin.track.users.banUser")}
                    </button>
                  )}
                </div>
                {actionMsg && <div className="font-mono text-[10px] text-green-400">{actionMsg}</div>}
              </div>

              <div className="border border-bg-border bg-bg-surface">
                <div className="px-4 py-3 border-b border-bg-border flex items-center justify-between">
                  <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.users.activityLabel")} ({selected.activity.length} {t("admin.track.users.events")})</div>
                </div>
                {selected.activity.length === 0
                  ? <div className="px-4 py-6 font-mono text-[10px] text-text-muted opacity-60 text-center">{t("admin.track.users.noActivity")}</div>
                  : (
                    <div className="divide-y divide-bg-border max-h-72 overflow-y-auto">
                      {selected.activity.map((ev, i) => (
                        <div key={i} className="flex items-start gap-3 px-4 py-2.5">
                          <span className="font-mono text-[9px] text-text-muted w-14 shrink-0 pt-0.5">{timeAgo(ev.created_at)}</span>
                          <span className={`font-mono text-[9px] border px-1.5 py-0.5 shrink-0 ${ev.event === "pageview" ? "border-bg-border text-text-muted" : ev.event.includes("form") ? "border-yellow-500/30 text-yellow-400" : ev.event === "sign_up" ? "border-cyan-primary/30 text-cyan-primary" : "border-violet-500/30 text-violet-400"}`}>
                            {ev.event}
                          </span>
                          <span className="font-mono text-[9px] text-text-secondary truncate flex-1">{ev.page}</span>
                          <span className="font-mono text-[9px] text-text-muted shrink-0">{[ev.device, ev.country].filter(Boolean).join(" · ")}</span>
                        </div>
                      ))}
                    </div>
                  )}
              </div>

              <div className="border border-bg-border bg-bg-surface">
                <div className="px-4 py-3 border-b border-bg-border">
                  <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.users.adminNotes")}</div>
                </div>
                {(selected.notes ?? []).length > 0 && (
                  <div className="divide-y divide-bg-border">
                    {selected.notes.map((n, i) => (
                      <div key={i} className="px-4 py-3 flex items-start gap-3">
                        <span className="font-mono text-[9px] text-text-muted shrink-0 mt-0.5">{timeAgo(n.created_at)}</span>
                        <p className="font-body text-xs text-text-secondary leading-relaxed">{n.note}</p>
                      </div>
                    ))}
                  </div>
                )}
                <div className="p-3 flex gap-2">
                  <input
                    value={noteInput}
                    onChange={e => setNoteInput(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && void addNote(selected.id)}
                    placeholder={t("admin.track.users.addNotePlaceholder")}
                    className="flex-1 bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
                  />
                  <button disabled={saving || !noteInput.trim()} onClick={() => void addNote(selected.id)}
                    className="px-3 py-2 min-h-[44px] bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/90 transition-colors disabled:opacity-40">
                    {t("admin.track.users.add")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!selected && !detailLoad && (
        <div className="hidden md:flex flex-1 items-center justify-center">
          <div className="text-center">
            <div className="font-mono text-[10px] text-text-muted tracking-widest uppercase">{t("admin.track.users.selectUser")}</div>
            <div className="font-mono text-[9px] text-text-muted opacity-60 mt-1">{t("admin.track.users.selectUserHint")}</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Chat Track tab ────────────────────────────────────────────────────────────
interface SupportMsg {
  id: string; client_id: string; role: string;
  content: string | null; media_type: string | null;
  read_at: string | null; created_at: string;
  client_name: string; client_email: string;
}
interface DevMsg {
  id: string; developer_id: string; sender_role: string;
  content: string | null; media_type: string | null;
  read_at: string | null; created_at: string;
  developer_name: string; developer_email: string;
}
interface Conversation {
  id: string; name: string; email: string;
  lastMsg: string; lastAt: string; unread: number;
}

function ChatTab() {
  const t = useT();
  const [loading, setLoading]           = useState(true);
  const [support, setSupport]           = useState<SupportMsg[]>([]);
  const [devMsgs, setDevMsgs]           = useState<DevMsg[]>([]);
  const [chatType, setChatType]         = useState<"client" | "dev">("client");
  const [selectedId, setSelectedId]     = useState<string | null>(null);
  const [search, setSearch]             = useState("");
  const [showCreate, setShowCreate]     = useState(false);
  const [createForm, setCreateForm]     = useState({ email: "", full_name: "", role: "client" as "client" | "developer" | "admin", password: "" });
  const [creating, setCreating]         = useState(false);
  const [createMsg, setCreateMsg]       = useState<{ text: string; ok: boolean } | null>(null);

  const syncChat = useCallback(() => {
    fetch("/api/admin/track/chat?limit=200")
      .then(r => r.json())
      .then((d: { support?: SupportMsg[]; dev?: DevMsg[] }) => {
        setSupport(Array.isArray(d.support) ? d.support : []);
        setDevMsgs(Array.isArray(d.dev) ? d.dev : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    syncChat();
    const id = setInterval(syncChat, 5000);
    return () => clearInterval(id);
  }, [syncChat]);

  async function createUser() {
    if (!createForm.email.trim() || creating) return;
    setCreating(true);
    setCreateMsg(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const d = await res.json() as { error?: string };
      if (res.ok) {
        setCreateMsg({ text: "User created successfully", ok: true });
        setCreateForm({ email: "", full_name: "", role: "client", password: "" });
        setShowCreate(false);
      } else {
        setCreateMsg({ text: d.error ?? "Failed to create user", ok: false });
      }
    } catch {
      setCreateMsg({ text: "Network error", ok: false });
    } finally {
      setCreating(false);
    }
  }

  // Build conversation list from flat messages
  const conversations = useMemo<Conversation[]>(() => {
    const map = new Map<string, Conversation>();
    const msgs = chatType === "client"
      ? support.slice().sort((a, b) => a.created_at.localeCompare(b.created_at))
      : devMsgs.slice().sort((a, b) => a.created_at.localeCompare(b.created_at));

    for (const m of msgs) {
      const uid  = chatType === "client" ? (m as SupportMsg).client_id : (m as DevMsg).developer_id;
      const name = chatType === "client" ? (m as SupportMsg).client_name : (m as DevMsg).developer_name;
      const email= chatType === "client" ? (m as SupportMsg).client_email : (m as DevMsg).developer_email;
      const prev = map.get(uid);
      const unread = !m.read_at ? 1 : 0;
      if (!prev) {
        map.set(uid, { id: uid, name, email, lastMsg: m.content ?? "(media)", lastAt: m.created_at, unread });
      } else {
        map.set(uid, { ...prev, lastMsg: m.content ?? "(media)", lastAt: m.created_at, unread: prev.unread + unread });
      }
    }
    return [...map.values()]
      .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
      .filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.email.toLowerCase().includes(search.toLowerCase()));
  }, [chatType, support, devMsgs, search]);

  // Thread for selected conversation — sorted ascending (oldest first)
  const thread = useMemo(() => {
    if (!selectedId) return [];
    if (chatType === "client") {
      return support
        .filter(m => m.client_id === selectedId)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    }
    return devMsgs
      .filter(m => m.developer_id === selectedId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [chatType, support, devMsgs, selectedId]);

  const selectedConv = conversations.find(c => c.id === selectedId);

  const ROLE_STYLE: Record<string, string> = {
    client:    "border-cyan-primary/30 text-cyan-primary",
    developer: "border-violet-400/30 text-violet-400",
    admin:     "border-orange-400/30 text-orange-400",
  };

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left: conversation list */}
      <div className={`flex flex-col border-r border-bg-border ${selectedId ? "hidden md:flex md:w-72 shrink-0" : "flex-1 md:w-72 md:flex-none md:shrink-0"}`}>
        {/* Sub-tabs + create button */}
        <div className="flex border-b border-bg-border shrink-0">
          {(["client", "dev"] as const).map(tab => (
            <button key={tab} onClick={() => { setChatType(tab); setSelectedId(null); }}
              className={`flex-1 px-4 py-3 min-h-[44px] font-mono text-[10px] uppercase tracking-widest border-b-2 transition-colors ${
                chatType === tab ? "border-cyan-primary text-cyan-primary" : "border-transparent text-text-muted hover:text-text-primary"
              }`}>
              {tab === "client" ? t("admin.track.chat.clients") : t("admin.track.chat.devs")}
            </button>
          ))}
          <button
            onClick={() => setShowCreate(v => !v)}
            className="px-4 py-3 min-h-[44px] min-w-[44px] font-mono text-[10px] text-text-muted hover:text-cyan-primary transition-colors border-b-2 border-transparent shrink-0"
            title={t("admin.track.chat.createNewUser")}
          >
            {t("admin.track.chat.newUser")}
          </button>
        </div>

        {/* Create user form */}
        {showCreate && (
          <div className="border-b border-bg-border p-3 flex flex-col gap-2 bg-bg-surface shrink-0">
            <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("admin.track.chat.newUserLabel")}</div>
            <input
              value={createForm.email}
              onChange={e => setCreateForm(p => ({ ...p, email: e.target.value }))}
              placeholder={t("admin.track.users.emailPlaceholder")}
              type="email"
              className="bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
            />
            <input
              value={createForm.full_name}
              onChange={e => setCreateForm(p => ({ ...p, full_name: e.target.value }))}
              placeholder={t("admin.track.users.fullNamePlaceholder")}
              className="bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
            />
            <input
              value={createForm.password}
              onChange={e => setCreateForm(p => ({ ...p, password: e.target.value }))}
              placeholder={t("admin.track.users.passwordPlaceholderShort")}
              type="password"
              className="bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
            />
            <div className="flex gap-1 flex-wrap">
              {(["client", "developer", "admin"] as const).map(r => (
                <button key={r} onClick={() => setCreateForm(p => ({ ...p, role: r }))}
                  className={`flex-1 font-mono text-[9px] px-2 py-2 min-h-[36px] border transition-colors ${createForm.role === r ? ROLE_STYLE[r] : "border-bg-border text-text-muted hover:text-text-primary"}`}>
                  {r}
                </button>
              ))}
            </div>
            {createMsg && (
              <div className={`font-mono text-[9px] ${createMsg.ok ? "text-green-400" : "text-red-400"}`}>{createMsg.text}</div>
            )}
            <div className="flex gap-2 flex-wrap">
              <button disabled={!createForm.email.trim() || creating} onClick={() => void createUser()}
                className="flex-1 font-mono text-[9px] uppercase tracking-widest px-3 py-2 min-h-[36px] bg-cyan-primary text-bg-base hover:bg-cyan-primary/80 transition-colors disabled:opacity-40">
                {creating ? t("admin.track.users.creating") : t("admin.track.users.create")}
              </button>
              <button onClick={() => { setShowCreate(false); setCreateMsg(null); }}
                className="font-mono text-[9px] uppercase tracking-widest px-3 py-2 min-h-[36px] border border-bg-border text-text-muted hover:text-text-primary transition-colors">
                {t("admin.track.users.cancel")}
              </button>
            </div>
          </div>
        )}

        <div className="p-2 border-b border-bg-border shrink-0">
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t("admin.track.chat.searchPlaceholder")}
            className="w-full bg-bg-base border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted focus:outline-none focus:border-cyan-primary/60"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-bg-border">
          {loading && Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-bg-card animate-pulse mx-3 my-2" />
          ))}
          {!loading && conversations.length === 0 && (
            <div className="py-16 text-center font-mono text-[10px] text-text-muted">{t("admin.track.chat.noConversations")}</div>
          )}
          {conversations.map(conv => (
            <button
              key={conv.id}
              onClick={() => setSelectedId(conv.id)}
              className={`w-full flex items-start gap-3 px-4 py-3.5 text-left hover:bg-bg-card transition-colors ${
                selectedId === conv.id ? "bg-bg-card border-l-2 border-cyan-primary" : ""
              }`}
            >
              <div className="size-8 rounded-full border border-bg-border bg-bg-surface flex items-center justify-center font-mono text-xs font-bold shrink-0">
                {conv.name[0]?.toUpperCase() ?? "?"}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <span className="font-body text-sm font-medium text-text-primary truncate">{conv.name}</span>
                  {conv.unread > 0 && (
                    <span className="font-mono text-[8px] bg-cyan-primary text-bg-base rounded-full px-1.5 shrink-0">
                      {conv.unread}
                    </span>
                  )}
                </div>
                <div className="font-mono text-[9px] text-text-muted truncate">{conv.lastMsg}</div>
                <div className="font-mono text-[8px] text-text-muted mt-0.5">{timeAgo(conv.lastAt)}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Right: message table view */}
      {selectedId ? (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Thread header */}
          <div className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-bg-border shrink-0">
            <button onClick={() => setSelectedId(null)} className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center font-mono text-[14px] text-text-muted hover:text-text-primary">←</button>
            <div className="flex-1 min-w-0">
              <div className="font-body text-sm font-semibold text-text-primary truncate">{selectedConv?.name}</div>
              <div className="font-mono text-[9px] text-text-muted truncate">{selectedConv?.email}</div>
            </div>
            <span className="font-mono text-[9px] text-text-muted border border-bg-border px-2 py-1 shrink-0">
              {thread.length} {t("admin.track.chat.msgs")}
            </span>
          </div>

          {/* Message table */}
          {thread.length === 0 ? (
            <div className="flex-1 flex items-center justify-center font-mono text-[10px] text-text-muted">
              {t("admin.track.chat.noMessages")}
            </div>
          ) : (
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left min-w-[640px]">
                <thead className="sticky top-0 bg-bg-base z-10">
                  <tr className="border-b border-bg-border">
                    <th className="py-2 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase w-32">{t("admin.track.chat.timeHeader")}</th>
                    <th className="py-2 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase w-24">{t("admin.track.chat.fromHeader")}</th>
                    <th className="py-2 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase">{t("admin.track.chat.messageHeader")}</th>
                    <th className="py-2 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase w-16">{t("admin.track.chat.readHeader")}</th>
                  </tr>
                </thead>
                <tbody>
                  {thread.map(m => {
                    const role = chatType === "client" ? (m as SupportMsg).role : (m as DevMsg).sender_role;
                    const isAdmin = role === "admin";
                    return (
                      <tr
                        key={m.id}
                        className={`border-b border-bg-border/50 transition-colors hover:bg-bg-card/50 ${
                          isAdmin ? "bg-cyan-primary/3" : ""
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-mono text-[9px] text-text-muted">{timeAgo(m.created_at)}</div>
                          <div className="font-mono text-[8px] text-text-muted/60">
                            {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className={`font-mono text-[8px] border px-1.5 py-0.5 ${
                            isAdmin ? "border-orange-400/30 text-orange-400" : ROLE_STYLE[role] ?? ROLE_STYLE.client
                          }`}>
                            {role}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          {m.content ? (
                            <p className="font-body text-xs text-text-primary leading-relaxed">{m.content}</p>
                          ) : (
                            <span className="font-mono text-[9px] text-text-muted italic">
                              (media: {m.media_type ?? "file"})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          {m.read_at ? (
                            <span className="font-mono text-[9px] text-green-400">✓</span>
                          ) : (
                            <span className="font-mono text-[9px] text-text-muted/40">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="px-4 md:px-5 py-2.5 border-t border-bg-border shrink-0">
            <div className="font-mono text-[9px] text-text-muted">
              {t("admin.track.chat.viewOnly")}
            </div>
          </div>
        </div>
      ) : (
        <div className="hidden md:flex flex-1 items-center justify-center">
          <div className="text-center">
            <div className="font-mono text-[10px] text-text-muted tracking-widest uppercase">{t("admin.track.chat.selectConversation")}</div>
            <div className="font-mono text-[9px] text-text-muted opacity-60 mt-1">{t("admin.track.chat.selectConversationHint")}</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Root page — tab container
// ══════════════════════════════════════════════════════════════════════════════
export default function AdminTrackPage() {
  const t = useT();
  const [tab, setTab] = useState<"analytics" | "users" | "chat">("analytics");

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="sticky top-0 z-10 bg-bg-base border-b border-bg-border px-4 md:px-8 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div>
          <h1 className="font-display text-xl font-black text-text-primary tracking-tight">{t("admin.track.heading")}</h1>
          <p className="font-mono text-[10px] text-text-muted mt-0.5">{t("admin.track.subtitle")}</p>
        </div>
        <div className="flex border border-bg-border overflow-hidden self-start sm:self-auto">
          {(["analytics", "users", "chat"] as const).map(tabItem => (
            <button key={tabItem} onClick={() => setTab(tabItem)}
              className={`px-4 sm:px-5 py-2.5 min-h-[40px] font-mono text-[10px] tracking-widest uppercase transition-colors ${tab === tabItem ? "bg-cyan-primary text-bg-base" : "text-text-muted hover:text-text-primary hover:bg-bg-card"}`}>
              {t(`admin.track.tabs.${tabItem}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {tab === "analytics" ? <AnalyticsTab /> : tab === "users" ? <UsersTab /> : <ChatTab />}
      </div>
    </div>
  );
}
