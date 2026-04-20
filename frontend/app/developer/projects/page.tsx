"use client";

import { useEffect, useState, useCallback } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";

interface DevProject {
  id: string;
  solution_name: string;
  stage: string;
  stage_description: string | null;
  estimated_completion: string | null;
  deadline: string | null;
  created_at: string;
  client: { id: string; full_name: string; company_name: string | null } | null;
}

interface ProjectTask {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  checklist: unknown[];
  position: number;
}

const STAGES = [
  { key: "development",   label: "Development",  color: "#60a5fa" },
  { key: "testing",       label: "Testing",      color: "#facc15" },
  { key: "client_review", label: "Review",       color: "#fb923c" },
  { key: "live",          label: "Live",         color: "#00d4d0" },
  { key: "maintenance",   label: "Maintenance",  color: "#a0a0a0" },
] as const;

const STAGE_COLOR: Record<string, string> = Object.fromEntries(STAGES.map(s => [s.key, s.color]));

const STATUS_STYLE: Record<string, string> = {
  todo:        "text-text-muted    border-bg-border",
  in_progress: "text-yellow-400    border-yellow-400/30    bg-yellow-400/5",
  done:        "text-emerald-400   border-emerald-400/30   bg-emerald-400/5",
};

const PRIORITY_DOT: Record<string, string> = {
  low: "bg-text-muted/40", medium: "bg-yellow-400", high: "bg-red-400",
};

function fmtDate(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
}

export default function DeveloperProjectsPage() {
  const [projects, setProjects] = useState<DevProject[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [tasks,    setTasks]    = useState<Record<string, ProjectTask[]>>({});
  const [taskLoading, setTaskLoading] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/developer/projects")
      .then(async r => {
        const d = await r.json() as unknown;
        if (!r.ok) {
          throw new Error((d as { error?: string }).error ?? `HTTP ${r.status}`);
        }
        setProjects(Array.isArray(d) ? d as DevProject[] : []);
        setLoading(false);
      })
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  }, []);

  const loadTasks = useCallback(async (projectId: string) => {
    setTaskLoading(projectId);
    try {
      const res = await fetch(`/api/developer/project-tasks?project_id=${projectId}`);
      const data = await res.json();
      setTasks(prev => ({ ...prev, [projectId]: Array.isArray(data) ? data as ProjectTask[] : [] }));
    } finally {
      setTaskLoading(null);
    }
  }, []);

  function toggleProject(projectId: string) {
    if (expanded === projectId) {
      setExpanded(null);
    } else {
      setExpanded(projectId);
      if (!tasks[projectId]) void loadTasks(projectId);
    }
  }

  async function updateTaskStatus(taskId: string, projectId: string, status: string) {
    setTasks(prev => ({
      ...prev,
      [projectId]: (prev[projectId] ?? []).map(t =>
        t.id === taskId ? { ...t, status } : t,
      ),
    }));
    await fetch(`/api/developer/project-tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  return (
    <div className="p-8 max-w-4xl">
      <div className="pt-2 pb-8">
        <BracketLabel variant="cyan">Developer</BracketLabel>
        <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
          My Projects
        </h1>
        <p className="font-mono text-[10px] text-text-muted tracking-widest mt-1">
          Projects assigned to you · click to see tasks & stages
        </p>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-bg-border">
          <p className="font-body text-sm text-text-secondary">No projects assigned yet.</p>
          <p className="font-mono text-[10px] text-text-muted mt-1 tracking-widest">
            The admin will assign you to projects from the Solutions panel.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {projects.map(p => {
            const stageIdx   = STAGES.findIndex(s => s.key === p.stage);
            const stageColor = STAGE_COLOR[p.stage] ?? "#555";
            const client     = p.client;
            const isOverdue  = p.deadline && new Date(p.deadline) < new Date() && p.stage !== "live";
            const isExpanded = expanded === p.id;
            const projectTasks = tasks[p.id] ?? [];
            const doneCount = projectTasks.filter(t => t.status === "done").length;

            return (
              <div key={p.id} className={`bg-bg-card border transition-colors ${isExpanded ? "border-cyan-primary/30" : "border-bg-border"}`}>
                {/* Project header — clickable */}
                <div
                  className="p-6 cursor-pointer select-none"
                  onClick={() => toggleProject(p.id)}
                >
                  <div className="flex items-start justify-between gap-4 mb-5">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-xs text-text-muted shrink-0 transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`}>
                          ▶
                        </span>
                        <h2 className="font-display text-base font-semibold text-text-primary">
                          {p.solution_name}
                        </h2>
                      </div>
                      {p.stage_description && (
                        <p className="font-body text-xs text-text-secondary ml-5">{p.stage_description}</p>
                      )}
                      {client && (
                        <div className="flex items-center gap-1.5 mt-0.5 ml-5">
                          <span className="font-mono text-[9px] text-cyan-primary/70">Client:</span>
                          <span className="font-mono text-[9px] text-text-muted">
                            {client.full_name}
                            {client.company_name ? ` · ${client.company_name}` : ""}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className="font-mono text-[10px] tracking-widest uppercase px-2 py-0.5 border"
                        style={{ color: stageColor, borderColor: `${stageColor}40` }}
                      >
                        {p.stage.replace("_", " ")}
                      </span>
                      {p.deadline && (
                        <span className={`font-mono text-[9px] ${isOverdue ? "text-red-400" : "text-text-muted"}`}>
                          {isOverdue ? "⚠ " : ""}Deadline: {fmtDate(p.deadline)}
                        </span>
                      )}
                      {projectTasks.length > 0 && (
                        <span className="font-mono text-[9px] text-text-muted">
                          {doneCount}/{projectTasks.length} tasks done
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="flex items-center gap-1">
                    {STAGES.map((s, i) => (
                      <div key={s.key} className="flex items-center gap-1 flex-1">
                        <div
                          className="h-px flex-1 transition-all duration-500"
                          style={{ background: i <= stageIdx ? stageColor : "#333" }}
                        />
                        <div
                          className="size-2 rounded-full shrink-0 transition-all duration-500"
                          style={{ background: i <= stageIdx ? stageColor : "#333" }}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 mt-3">
                    {STAGES.map((s, i) => (
                      <span key={s.key} className={`font-mono text-[8px] tracking-widest ${i === stageIdx ? "text-text-primary" : "text-text-muted opacity-40"}`}>
                        {s.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Expanded: Project tasks */}
                {isExpanded && (
                  <div className="border-t border-bg-border/60 px-6 py-5">
                    <div className="flex items-center justify-between mb-4">
                      <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                        Tasks & Steps ({projectTasks.length})
                      </span>
                      {projectTasks.length > 0 && (
                        <span className="font-mono text-[9px] text-emerald-400">
                          {Math.round((doneCount / projectTasks.length) * 100)}% complete
                        </span>
                      )}
                    </div>

                    {taskLoading === p.id ? (
                      <div className="space-y-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <div key={i} className="h-12 bg-bg-surface border border-bg-border animate-pulse" />
                        ))}
                      </div>
                    ) : projectTasks.length === 0 ? (
                      <p className="font-mono text-[10px] text-text-muted italic py-4">
                        No tasks created for this project yet. Admin will add tasks from the Solutions panel.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {projectTasks.map(task => (
                          <div
                            key={task.id}
                            className="flex items-center gap-3 px-4 py-3 bg-bg-surface border border-bg-border hover:border-bg-border/80 transition-colors"
                          >
                            {/* Priority dot */}
                            <div className={`size-2 rounded-full shrink-0 ${PRIORITY_DOT[task.priority] ?? PRIORITY_DOT.medium}`} />

                            {/* Title + description */}
                            <div className="flex-1 min-w-0">
                              <div className="font-body text-sm text-text-primary truncate">
                                {task.title}
                              </div>
                              {task.description && (
                                <div className="font-mono text-[10px] text-text-muted truncate mt-0.5">
                                  {task.description}
                                </div>
                              )}
                            </div>

                            {/* Due date */}
                            {task.due_date && (
                              <span className="font-mono text-[9px] text-text-muted shrink-0">
                                {fmtDate(task.due_date)}
                              </span>
                            )}

                            {/* Status selector */}
                            <select
                              value={task.status}
                              onClick={e => e.stopPropagation()}
                              onChange={e => void updateTaskStatus(task.id, p.id, e.target.value)}
                              className={`font-mono text-[9px] border px-2 py-0.5 outline-none bg-transparent cursor-pointer tracking-widest uppercase shrink-0 ${STATUS_STYLE[task.status] ?? ""}`}
                            >
                              <option value="todo">Todo</option>
                              <option value="in_progress">In Progress</option>
                              <option value="done">Done</option>
                            </select>
                          </div>
                        ))}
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
