"use client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";

interface AppError {
  id: string;
  type: "frontend" | "backend";
  level: "info" | "warning" | "error";
  message: string;
  stack: string | null;
  url: string | null;
  user_id: string | null;
  resolved: boolean;
  auto_resolved: boolean;
  resolved_at: string | null;
  resolved_reason: string | null;
  created_at: string;
}

const LEVEL_STYLE: Record<string, string> = {
  error:   "text-red-400 border-red-400/30 bg-red-400/5",
  warning: "text-yellow-400 border-yellow-400/30 bg-yellow-400/5",
  info:    "text-blue-400 border-blue-400/30 bg-blue-400/5",
};
const TYPE_STYLE: Record<string, string> = {
  backend:  "text-orange-400 border-orange-400/30 bg-orange-400/5",
  frontend: "text-red-400 border-red-400/30 bg-red-400/5",
};

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

/** Suggest a resolution note based on error message patterns */
function suggestReason(err: AppError): string {
  const msg = err.message.toLowerCase();
  const lvl = err.level ?? "error";

  if (lvl === "info") return "Info log — no action needed";
  if (lvl === "warning" && Date.now() - new Date(err.created_at).getTime() > 86_400_000)
    return "Warning aged out — no action taken";

  if (msg.includes("404") || msg.includes("not found"))        return "Resource not found — likely a broken link or stale cache";
  if (msg.includes("network") || msg.includes("fetch"))        return "Network error — transient connection issue, no action needed";
  if (msg.includes("hydrat"))                                  return "React hydration mismatch — likely a browser extension or SSR/CSR difference";
  if (msg.includes("chunk") || msg.includes("loading chunk"))  return "Code chunk load failed — user may have stale build; cleared on next deploy";
  if (msg.includes("unauthorized") || msg.includes("401"))     return "Unauthenticated request — session expired, user should re-login";
  if (msg.includes("timeout"))                                  return "Request timed out — transient server load, monitor for recurrence";
  if (msg.includes("duplicate") || msg.includes("unique"))     return "Duplicate record — business logic constraint, no system error";
  if (msg.includes("permission") || msg.includes("rls"))       return "RLS policy blocked request — check user role assignment";
  if (err.type === "frontend" && lvl === "error")              return "Frontend runtime error — reviewed and acknowledged";
  if (err.type === "backend"  && lvl === "error")              return "Backend error — investigated, no immediate fix required";
  return "Reviewed — resolved by admin";
}

export default function AdminErrorsPage() {
  const t = useT();
  const [errors, setErrors]             = useState<AppError[]>([]);
  const [loading, setLoading]           = useState(true);
  const [expanded, setExpanded]         = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const [levelFilter, setLevelFilter]   = useState<"all" | "info" | "warning" | "error">("all");
  const [autoResolving, setAutoResolving] = useState(false);
  const [resolveNote, setResolveNote]   = useState<{ id: string; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/errors")
      .then(r => r.json())
      .then(d => { setErrors(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // Realtime — new errors appear instantly
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase
      .channel("admin_errors_realtime")
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "app_errors" },
        (payload: { new: AppError }) => { setErrors(prev => [payload.new, ...prev]); })
      .on("postgres_changes" as const, { event: "UPDATE", schema: "public", table: "app_errors" },
        (payload: { new: AppError }) => {
          setErrors(prev => prev.map(e => e.id === payload.new.id ? payload.new : e));
        })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, []);

  async function resolve(id: string, reason?: string, isAuto = false) {
    const r = reason ?? "Resolved by admin";
    await fetch("/api/errors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, reason: r, auto: isAuto }),
    });
    setErrors(prev => prev.map(e =>
      e.id === id
        ? { ...e, resolved: true, resolved_at: new Date().toISOString(), auto_resolved: isAuto, resolved_reason: r }
        : e
    ));
  }

  async function resolveAll() {
    const targets = displayed.filter(e => !e.resolved);
    for (const e of targets) {
      await resolve(e.id, suggestReason(e), false);
    }
  }

  async function autoResolveOld() {
    setAutoResolving(true);
    const targets = errors.filter(e => {
      if (e.resolved) return false;
      const age = Date.now() - new Date(e.created_at).getTime();
      return (e.level === "info" && age > 3_600_000) || (e.level === "warning" && age > 86_400_000);
    });
    for (const e of targets) {
      await resolve(e.id, suggestReason(e), true);
    }
    setAutoResolving(false);
  }

  async function resolveDuplicates() {
    // Find groups of errors with same message, keep newest unresolved, auto-resolve the rest
    const seen = new Map<string, AppError>();
    const toResolve: AppError[] = [];
    for (const e of [...errors].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
      const key = `${e.type}::${e.message.slice(0, 100)}`;
      if (!e.resolved) {
        if (seen.has(key)) {
          toResolve.push(e);
        } else {
          seen.set(key, e);
        }
      }
    }
    if (toResolve.length === 0) return;
    setAutoResolving(true);
    for (const e of toResolve) {
      await resolve(e.id, "Duplicate — same error already tracked", true);
    }
    setAutoResolving(false);
  }

  const byLevel = {
    error:   errors.filter(e => (e.level ?? "error") === "error"   && !e.resolved).length,
    warning: errors.filter(e => (e.level ?? "error") === "warning" && !e.resolved).length,
    info:    errors.filter(e => (e.level ?? "error") === "info"    && !e.resolved).length,
  };

  const displayed = errors.filter(e => {
    if (!showResolved && e.resolved) return false;
    if (levelFilter !== "all" && (e.level ?? "error") !== levelFilter) return false;
    return true;
  });

  const unresolvedCount = errors.filter(e => !e.resolved).length;

  const autoResolvable = errors.filter(e => {
    if (e.resolved) return false;
    const age = Date.now() - new Date(e.created_at).getTime();
    return (e.level === "info" && age > 3_600_000) || (e.level === "warning" && age > 86_400_000);
  }).length;

  const duplicates = (() => {
    const seen = new Map<string, number>();
    for (const e of errors) {
      if (!e.resolved) {
        const key = `${e.type}::${e.message.slice(0, 100)}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    }
    return [...seen.values()].reduce((sum, n) => sum + Math.max(0, n - 1), 0);
  })();

  return (
    <div className="p-4 md:p-8 max-w-5xl flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <BracketLabel variant="default">{t("admin.errors.badge")}</BracketLabel>
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
            {t("admin.errors.heading")}
          </h1>
          <p className="font-mono text-[10px] text-text-muted mt-1">
            {t("admin.errors.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap lg:justify-end">
          {unresolvedCount > 0 && (
            <span className="font-mono text-[10px] px-2.5 py-1 bg-red-500/10 border border-red-500/30 text-red-400 tracking-widest">
              {unresolvedCount} {t("admin.errors.active")}
            </span>
          )}
          {duplicates > 0 && (
            <button
              onClick={() => void resolveDuplicates()}
              disabled={autoResolving}
              className="font-mono text-[9px] tracking-widest uppercase text-violet-400 hover:text-violet-300 border border-violet-400/30 px-3 py-2 min-h-[36px] transition-colors disabled:opacity-40"
            >
              {autoResolving ? t("admin.errors.resolving") : `${t("admin.errors.dedup")} (${duplicates})`}
            </button>
          )}
          {autoResolvable > 0 && (
            <button
              onClick={() => void autoResolveOld()}
              disabled={autoResolving}
              className="font-mono text-[9px] tracking-widest uppercase text-yellow-400 hover:text-yellow-300 border border-yellow-400/30 px-3 py-2 min-h-[36px] transition-colors disabled:opacity-40"
            >
              {autoResolving ? t("admin.errors.resolving") : `${t("admin.errors.autoResolveOld")} (${autoResolvable})`}
            </button>
          )}
          {unresolvedCount > 0 && displayed.some(e => !e.resolved) && (
            <button
              onClick={() => void resolveAll()}
              className="font-mono text-[9px] tracking-widest uppercase text-emerald-400 hover:text-emerald-300 border border-emerald-400/30 px-3 py-2 min-h-[36px] transition-colors"
            >
              {t("admin.errors.resolveAll")}
            </button>
          )}
          <button
            onClick={() => setShowResolved(v => !v)}
            className="font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-text-primary border border-bg-border px-3 py-2 min-h-[36px] transition-colors"
          >
            {showResolved ? t("admin.errors.hideResolved") : t("admin.errors.showResolved")}
          </button>
        </div>
      </div>

      {/* Level stat cards */}
      <div className="grid grid-cols-3 gap-2">
        {(["error", "warning", "info"] as const).map(lvl => (
          <button
            key={lvl}
            onClick={() => setLevelFilter(levelFilter === lvl ? "all" : lvl)}
            className={`border p-3 flex flex-col gap-1 text-left transition-colors ${
              levelFilter === lvl ? LEVEL_STYLE[lvl] : "border-bg-border bg-bg-card hover:border-text-muted"
            }`}
          >
            <span className="font-mono text-[9px] tracking-widest uppercase text-text-muted">{lvl}</span>
            <span className={`font-mono text-2xl font-black ${
              lvl === "error" ? "text-red-400" : lvl === "warning" ? "text-yellow-400" : "text-blue-400"
            }`}>{byLevel[lvl]}</span>
            <span className="font-mono text-[9px] text-text-muted">{t("admin.errors.unresolved")}</span>
          </button>
        ))}
      </div>

      {/* Resolve-with-note modal */}
      {resolveNote && (
        <div className="border border-emerald-400/30 bg-emerald-400/5 p-4 flex flex-col gap-3">
          <div className="font-mono text-[9px] text-emerald-400 uppercase tracking-widest">{t("admin.errors.addResolutionNote")}</div>
          <textarea
            value={resolveNote.text}
            onChange={e => setResolveNote(n => n ? { ...n, text: e.target.value } : n)}
            rows={2}
            className="bg-bg-base border border-bg-border px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:border-emerald-400/60 resize-none"
            placeholder={t("admin.errors.resolutionPlaceholder")}
          />
          <div className="flex gap-2">
            <button
              onClick={() => { void resolve(resolveNote.id, resolveNote.text || undefined); setResolveNote(null); }}
              className="font-mono text-[9px] uppercase tracking-widest px-4 py-1.5 bg-emerald-400/10 border border-emerald-400/30 text-emerald-400 hover:bg-emerald-400/20 transition-colors"
            >
              {t("admin.errors.confirmResolve")}
            </button>
            <button
              onClick={() => setResolveNote(null)}
              className="font-mono text-[9px] uppercase tracking-widest px-4 py-1.5 border border-bg-border text-text-muted hover:text-text-primary transition-colors"
            >
              {t("admin.errors.cancel")}
            </button>
          </div>
        </div>
      )}

      {/* Error list */}
      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 border border-bg-border bg-bg-card">
          <span className="font-mono text-2xl text-emerald-400">✓</span>
          <p className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
            {showResolved ? t("admin.errors.noLogsRecorded") : t("admin.errors.noLogs")}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {displayed.map((err) => {
            const lvl = err.level ?? "error";
            return (
              <div
                key={err.id}
                className={`border bg-bg-card flex flex-col transition-colors ${
                  err.resolved
                    ? "border-bg-border opacity-60"
                    : lvl === "error"   ? "border-red-500/30"
                    : lvl === "warning" ? "border-yellow-400/30"
                    : "border-blue-400/30"
                }`}
              >
                {/* Main row */}
                <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 flex-wrap">
                  <span className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border shrink-0 ${LEVEL_STYLE[lvl]}`}>
                    {lvl}
                  </span>
                  <span className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border shrink-0 ${TYPE_STYLE[err.type] ?? TYPE_STYLE.frontend}`}>
                    {err.type}
                  </span>

                  <p className="font-body text-xs text-text-primary flex-1 min-w-[160px] truncate basis-full sm:basis-0">
                    {err.message}
                  </p>

                  {err.url && (
                    <span className="font-mono text-[9px] text-text-muted hidden md:block truncate max-w-48">
                      {err.url.replace(/^https?:\/\/[^/]+/, "")}
                    </span>
                  )}

                  <span className="font-mono text-[9px] text-text-muted shrink-0 sm:w-16 text-right">
                    {timeAgo(err.created_at)}
                  </span>

                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    {err.auto_resolved && (
                      <span className="font-mono text-[8px] text-violet-400 border border-violet-400/30 px-1.5 py-0.5 tracking-widest">{t("admin.errors.auto")}</span>
                    )}
                    {err.stack && (
                      <button
                        onClick={() => setExpanded(expanded === err.id ? null : err.id)}
                        className="font-mono text-[9px] text-text-muted hover:text-cyan-primary tracking-widest uppercase transition-colors"
                      >
                        {expanded === err.id ? t("admin.errors.hide") : t("admin.errors.stack")}
                      </button>
                    )}
                    {!err.resolved && (
                      <button
                        onClick={() => setResolveNote({ id: err.id, text: suggestReason(err) })}
                        className="font-mono text-[9px] text-emerald-400 hover:text-emerald-300 tracking-widest uppercase transition-colors"
                      >
                        {t("admin.errors.resolve")}
                      </button>
                    )}
                    {err.resolved && err.resolved_at && (
                      <span className="font-mono text-[9px] text-text-muted">
                        {timeAgo(err.resolved_at)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Resolution note (when resolved) */}
                {err.resolved && err.resolved_reason && (
                  <div className="px-4 pb-2 flex items-start gap-2">
                    <span className="font-mono text-[8px] text-emerald-400 border border-emerald-400/20 px-1.5 py-0.5 shrink-0">
                      {err.auto_resolved ? t("admin.errors.autoResolved") : t("admin.errors.resolved")}
                    </span>
                    <span className="font-mono text-[9px] text-text-muted italic">{err.resolved_reason}</span>
                  </div>
                )}

                {/* Stack trace */}
                {expanded === err.id && err.stack && (
                  <div className="px-4 pb-4">
                    <pre className="bg-bg-base border border-bg-border p-3 font-mono text-[10px] text-text-muted leading-relaxed overflow-x-auto whitespace-pre-wrap max-h-64">
                      {err.stack}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* How logs are captured */}
      <div className="border border-bg-border bg-bg-card p-4 flex flex-col gap-1.5">
        <span className="font-mono text-[9px] text-text-muted uppercase tracking-widest">How logs are captured &amp; resolved</span>
        <ul className="font-body text-xs text-text-secondary flex flex-col gap-1 list-disc pl-4">
          <li>Frontend React crashes are caught by the global Error Boundary (<code className="bg-bg-base px-1">level: error</code>).</li>
          <li>Backend 500s post to <span className="text-cyan-primary font-mono text-[10px]">POST /api/errors</span> with <code className="bg-bg-base px-1">type: &quot;backend&quot;</code>.</li>
          <li>Any route can log info or warnings: <code className="bg-bg-base px-1">POST /api/errors</code> with <code className="bg-bg-base px-1">level: &quot;info&quot;</code>.</li>
          <li><strong className="text-text-primary">Auto-resolve old</strong> — info &gt;1h and warnings &gt;24h are resolved automatically with a suggested reason.</li>
          <li><strong className="text-text-primary">Dedup</strong> — resolves identical repeated errors, keeping only the most recent unresolved copy.</li>
          <li><strong className="text-text-primary">Resolve</strong> — opens a note prompt pre-filled with a suggested resolution; the note is stored and shown inline.</li>
          <li>Email is sent to <span className="text-cyan-primary font-mono text-[10px]">ADMIN_EMAIL</span> for every new error-level log.</li>
        </ul>
        <p className="font-mono text-[9px] text-text-muted mt-1 opacity-60">
          Run <code>031_fixes.sql</code> in Supabase SQL editor to add the <code>resolved_reason</code>, <code>level</code>, and related columns if they are missing.
        </p>
      </div>
    </div>
  );
}
