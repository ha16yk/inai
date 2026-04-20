"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { apiFetch } from "@/lib/api/client";

interface Project {
  id: string;
  solution_name: string;
  stage: string;
  stage_description: string | null;
  estimated_completion: string | null;
  deadline: string | null;
  assignment_id: string | null;
  solution_id: string | null;
  created_at: string;
}

interface Assignment {
  id: string;
  project_id: string | null;
  billing_cycle: string;
  price_amd: number;
  status: string;
  start_date: string;
  next_billing_date: string | null;
  solution: { id: string; title_en: string; slug: string; category: string } | null;
}

interface OverviewData {
  projects: Project[];
  assignments: Assignment[];
  errors: string[];
}

const STAGES = [
  { key: "development",   label: "Development",  color: "#60a5fa" },
  { key: "testing",       label: "Testing",      color: "#facc15" },
  { key: "client_review", label: "Review",       color: "#fb923c" },
  { key: "live",          label: "Live",         color: "#00d4d0" },
  { key: "maintenance",   label: "Maintenance",  color: "#a0a0a0" },
];
const STAGE_COLOR: Record<string, string> = Object.fromEntries(STAGES.map(s => [s.key, s.color]));

const CYCLE_LABEL: Record<string, string> = { monthly: "Monthly", annual: "Annual", one_time: "One-time" };

const STATUS_BADGE: Record<string, string> = {
  active:    "text-emerald-400 border-emerald-400/30 bg-emerald-400/5",
  paused:    "text-yellow-400  border-yellow-400/30  bg-yellow-400/5",
  cancelled: "text-text-muted  border-bg-border",
};

function fmtDate(s: string | null) {
  if (!s) return null;
  return new Date(s).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
}

function StageBar({ stage }: { stage: string }) {
  const stageIdx = STAGES.findIndex(s => s.key === stage);
  const color = STAGE_COLOR[stage] ?? "#555";
  return (
    <div>
      <div className="flex items-center gap-1 mb-1.5">
        {STAGES.map((s, i) => (
          <div key={s.key} className="flex items-center gap-1 flex-1">
            <div className="h-px flex-1 transition-all duration-500"
              style={{ background: i <= stageIdx ? color : "#333" }} />
            <div className="size-2 rounded-full shrink-0 transition-all duration-500"
              style={{ background: i <= stageIdx ? color : "#333" }} />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1">
        {STAGES.map((s, i) => (
          <span key={s.key} className={`font-mono text-[8px] tracking-widest flex-1 ${i === stageIdx ? "text-text-primary" : "text-text-muted opacity-40"}`}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SolutionsAndProjectsPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/client/overview")
      .then(r => r.json())
      .then((d: unknown) => {
        setData(d as OverviewData);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  // Build a map: assignment_id → assignment
  const assignmentById = new Map((data?.assignments ?? []).map(a => [a.id, a]));
  // Projects linked to assignments
  const linkedProjects = (data?.projects ?? []).filter(p => p.assignment_id);
  // Standalone projects (no assignment)
  const standaloneProjects = (data?.projects ?? []).filter(p => !p.assignment_id);

  const hasAnything = (data?.projects.length ?? 0) > 0 || (data?.assignments.length ?? 0) > 0;

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <div className="pt-4 pb-8 flex flex-col gap-2">
        <BracketLabel variant="default">Client Portal</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight">
          My Solutions & Projects
        </h1>
        <p className="font-body text-sm text-text-secondary">
          All your active AI solutions and running projects in one place.
        </p>
      </div>

      {error && (
        <div className="mb-6 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {data?.errors && data.errors.length > 0 && (
        <div className="mb-6 px-4 py-3 border border-orange-500/30 bg-orange-500/5 font-mono text-xs text-orange-400">
          {data.errors.join(" · ")}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-40 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : !hasAnything ? (
        <div className="py-20 text-center border border-dashed border-bg-border">
          <p className="font-body text-sm text-text-secondary">No solutions or projects yet.</p>
          <p className="font-mono text-[10px] text-text-muted mt-1 tracking-widest">
            Once your account is set up you&apos;ll see everything here.
          </p>
          <Link href="/book-demo"
            className="inline-block mt-4 font-mono text-[10px] text-cyan-primary tracking-widest uppercase hover:underline">
            Book a demo to get started
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-6">

          {/* ── Assigned solutions with project stage ── */}
          {linkedProjects.length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-4">
                <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                  Active Solutions
                </span>
                <div className="flex-1 h-px bg-bg-border" />
              </div>
              <div className="flex flex-col gap-4">
                {linkedProjects.map(p => {
                  const assignment = p.assignment_id ? assignmentById.get(p.assignment_id) : null;
                  const solution = assignment?.solution ?? null;
                  const stageColor = STAGE_COLOR[p.stage] ?? "#555";
                  const isOverdue = p.deadline && new Date(p.deadline) < new Date() && p.stage !== "live";

                  return (
                    <div key={p.id} className="p-4 md:p-6 bg-bg-card border border-bg-border">
                      {/* Header */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
                        <div className="flex flex-col gap-1 min-w-0 flex-1">
                          <h2 className="font-display text-base font-semibold text-text-primary break-words">
                            {solution?.title_en ?? p.solution_name}
                          </h2>
                          <div className="flex items-center gap-3 flex-wrap">
                            {solution?.category && (
                              <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase">
                                {solution.category.replace("_", " ")}
                              </span>
                            )}
                            {assignment && (
                              <span className="font-mono text-[9px] text-text-muted">
                                {CYCLE_LABEL[assignment.billing_cycle] ?? assignment.billing_cycle}
                                {assignment.price_amd > 0 && ` · ${assignment.price_amd.toLocaleString()} AMD`}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          {assignment && (
                            <span className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border ${STATUS_BADGE[assignment.status] ?? STATUS_BADGE.active}`}>
                              {assignment.status}
                            </span>
                          )}
                          <span
                            className="font-mono text-[10px] tracking-widest uppercase px-2 py-0.5 border"
                            style={{ color: stageColor, borderColor: `${stageColor}40` }}
                          >
                            {p.stage.replace("_", " ")}
                          </span>
                        </div>
                      </div>

                      {p.stage_description && (
                        <p className="font-body text-xs text-text-secondary mb-4">{p.stage_description}</p>
                      )}

                      <StageBar stage={p.stage} />

                      <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
                        <div className="flex items-center gap-4">
                          {p.estimated_completion && (
                            <span className="font-mono text-[9px] text-text-muted tracking-widest">
                              Est. done: {fmtDate(p.estimated_completion)}
                            </span>
                          )}
                          {p.deadline && (
                            <span className={`font-mono text-[9px] tracking-widest ${isOverdue ? "text-red-400" : "text-text-muted"}`}>
                              {isOverdue ? "⚠ Overdue: " : "Deadline: "}{fmtDate(p.deadline)}
                            </span>
                          )}
                        </div>
                        {assignment?.next_billing_date && (
                          <Link href="/dashboard/billing"
                            className="font-mono text-[9px] text-cyan-primary tracking-widest uppercase hover:underline">
                            Next bill: {fmtDate(assignment.next_billing_date)} →
                          </Link>
                        )}
                      </div>

                      {/* Client review action */}
                      {p.stage === "client_review" && (
                        <div className="mt-4 pt-3 border-t border-bg-border/50">
                          <span className="font-mono text-[10px] text-orange-400 tracking-widest uppercase block mb-2">
                            Action Required — Review & Approve
                          </span>
                          <Link href="/dashboard/projects">
                            <Button variant="filled" size="sm">Review Project →</Button>
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Standalone projects (no solution assignment) ── */}
          {standaloneProjects.length > 0 && (
            <section>
              <div className="flex items-center gap-3 mb-4">
                <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                  Projects
                </span>
                <div className="flex-1 h-px bg-bg-border" />
              </div>
              <div className="flex flex-col gap-4">
                {standaloneProjects.map(p => {
                  const stageColor = STAGE_COLOR[p.stage] ?? "#555";
                  const isOverdue = p.deadline && new Date(p.deadline) < new Date() && p.stage !== "live";

                  return (
                    <div key={p.id} className="p-4 md:p-6 bg-bg-card border border-bg-border">
                      <div className="flex items-start justify-between gap-4 mb-4">
                        <div>
                          <h2 className="font-display text-base font-semibold text-text-primary">
                            {p.solution_name}
                          </h2>
                          {p.stage_description && (
                            <p className="font-body text-xs text-text-secondary mt-1">{p.stage_description}</p>
                          )}
                        </div>
                        <span
                          className="font-mono text-[10px] tracking-widest uppercase px-2 py-0.5 border shrink-0"
                          style={{ color: stageColor, borderColor: `${stageColor}40` }}
                        >
                          {p.stage.replace("_", " ")}
                        </span>
                      </div>

                      <StageBar stage={p.stage} />

                      {(p.estimated_completion || p.deadline) && (
                        <div className="flex items-center gap-4 mt-3">
                          {p.estimated_completion && (
                            <span className="font-mono text-[9px] text-text-muted tracking-widest">
                              Est. done: {fmtDate(p.estimated_completion)}
                            </span>
                          )}
                          {p.deadline && (
                            <span className={`font-mono text-[9px] tracking-widest ${isOverdue ? "text-red-400" : "text-text-muted"}`}>
                              {isOverdue ? "⚠ Overdue: " : "Deadline: "}{fmtDate(p.deadline)}
                            </span>
                          )}
                        </div>
                      )}

                      {p.stage === "client_review" && (
                        <div className="mt-4 pt-3 border-t border-bg-border/50">
                          <span className="font-mono text-[10px] text-orange-400 tracking-widest uppercase block mb-2">
                            Action Required — Review & Approve
                          </span>
                          <Link href="/dashboard/projects">
                            <Button variant="filled" size="sm">Review Project →</Button>
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

        </div>
      )}
    </div>
  );
}
