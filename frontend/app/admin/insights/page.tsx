"use client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";

interface DiscoverSession {
  id: string;
  client_id: string | null;
  quiz_answers: Record<string, string>;
  ai_recommendations: { slug: string; title?: string; score?: number }[];
  session_summary: string | null;
  created_at: string;
  client: { id: string; full_name: string; company_name: string | null } | null;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function InsightsPage() {
  const [sessions, setSessions] = useState<DiscoverSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/discover-sessions")
      .then(r => r.ok ? r.json() as Promise<DiscoverSession[]> : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(d => { setSessions(d); setLoading(false); })
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  }, []);

  return (
    <div className="p-4 md:p-8 max-w-5xl">
      <div className="pt-4 pb-8">
        <BracketLabel variant="default">Admin</BracketLabel>
        <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
          Discover Insights
        </h1>
        <p className="font-mono text-[10px] text-text-muted tracking-widest mt-1">
          Client quiz sessions · AI recommendations
        </p>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="border border-dashed border-bg-border py-16 text-center">
          <div className="font-mono text-xs text-text-muted">No discover sessions yet</div>
          <div className="font-mono text-[10px] text-text-muted opacity-60 mt-1">
            Sessions appear here after clients complete the /discover quiz
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {sessions.map(s => {
            const isOpen = expanded === s.id;
            const recs = Array.isArray(s.ai_recommendations) ? s.ai_recommendations : [];
            return (
              <div key={s.id} className={`border transition-colors ${isOpen ? "border-cyan-primary/30 bg-bg-card" : "border-bg-border"}`}>
                <div
                  className="flex items-center gap-3 px-4 py-3 cursor-pointer select-none flex-wrap"
                  onClick={() => setExpanded(isOpen ? null : s.id)}
                >
                  <span className={`font-mono text-xs text-text-muted shrink-0 transition-transform duration-150 ${isOpen ? "rotate-90" : ""}`}>▶</span>
                  <div className="flex-1 min-w-0">
                    <span className="font-body text-sm text-text-primary font-medium">
                      {s.client?.full_name ?? "Anonymous"}
                    </span>
                    {s.client?.company_name && (
                      <span className="font-mono text-[10px] text-text-muted ml-2">{s.client.company_name}</span>
                    )}
                  </div>
                  <span className="font-mono text-[9px] border px-1.5 py-0.5 text-cyan-primary border-cyan-primary/30 shrink-0">
                    {recs.length} rec{recs.length !== 1 ? "s" : ""}
                  </span>
                  <span className="font-mono text-[10px] text-text-muted shrink-0">{timeAgo(s.created_at)}</span>
                </div>

                {isOpen && (
                  <div className="border-t border-bg-border/60 px-4 py-4 flex flex-col gap-4">
                    {s.session_summary && (
                      <div>
                        <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase block mb-1">Summary</span>
                        <p className="font-body text-sm text-text-secondary">{s.session_summary}</p>
                      </div>
                    )}

                    {Object.keys(s.quiz_answers).length > 0 && (
                      <div>
                        <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase block mb-2">Quiz Answers</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {Object.entries(s.quiz_answers).map(([k, v]) => (
                            <div key={k} className="flex flex-col gap-0.5">
                              <span className="font-mono text-[9px] text-text-muted capitalize">{k.replace(/_/g, " ")}</span>
                              <span className="font-body text-xs text-text-primary">{String(v)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {recs.length > 0 && (
                      <div>
                        <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase block mb-2">Recommendations</span>
                        <div className="flex flex-col gap-1">
                          {recs.map((r, i) => (
                            <div key={i} className="flex items-center gap-3 px-3 py-2 bg-bg-base border border-bg-border/60">
                              <span className="font-mono text-[10px] text-text-muted w-4 tabular-nums">{i + 1}</span>
                              <span className="font-body text-sm text-text-primary flex-1">{r.title ?? r.slug}</span>
                              <span className="font-mono text-[9px] text-text-muted">{r.slug}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
