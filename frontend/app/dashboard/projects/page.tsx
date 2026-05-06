"use client";
import { createClient } from "@/lib/supabase/client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/hooks/useAuth";
import { apiFetch } from "@/lib/api/client";
import { useT } from "@/lib/i18n";

interface Project {
  id: string;
  solution_name: string;
  stage: string;
  stage_description: string | null;
  estimated_completion: string | null;
}

export default function ProjectsPage() {
  const t = useT();
  const { user } = useAuth();

  const STAGES = [
    { key: "development",   label: t("dashboard.projectStages.development"), color: "#60a5fa" },
    { key: "testing",       label: t("dashboard.projectStages.testing"),     color: "#facc15" },
    { key: "client_review", label: t("dashboard.projectStages.client_review"), color: "#fb923c" },
    { key: "live",          label: t("dashboard.projectStages.live"),        color: "#00d4d0" },
    { key: "maintenance",   label: t("dashboard.projectStages.maintenance"), color: "#a0a0a0" },
  ];
  const [projects,  setProjects]  = useState<Project[]>([]);
  const [selected,  setSelected]  = useState<Project | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [feedback,  setFeedback]  = useState("");
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    void supabase.from("projects").select("id, solution_name, stage, stage_description, estimated_completion").eq("client_id", user.id).then(({ data }) => {
      setProjects(data ?? []);
      setLoading(false);
    }, () => {
      setLoading(false);
    });

    // Realtime: reflect stage updates from the developer/admin live
    const ch = supabase.channel(`client-projects-${user.id}`)
      .on("postgres_changes" as const,
        { event: "UPDATE", schema: "public", table: "projects", filter: `client_id=eq.${user.id}` },
        (payload: { new: Project }) => {
          setProjects(prev => prev.map(p => p.id === payload.new.id ? { ...p, ...payload.new } : p));
        },
      )
      .on("postgres_changes" as const,
        { event: "INSERT", schema: "public", table: "projects", filter: `client_id=eq.${user.id}` },
        (payload: { new: Project }) => {
          setProjects(prev => prev.some(p => p.id === payload.new.id) ? prev : [...prev, payload.new]);
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user]);

  async function handleApproval(projectId: string, approved: boolean) {
    setApproving(true);
    try {
      const res = await apiFetch(`/api/projects/${projectId}/approve`, {
        method: "POST",
        body: JSON.stringify({ approved, feedback: feedback.trim() || undefined }),
      });
      if (res.ok) {
        const { stage } = await res.json() as { stage: string };
        setProjects((prev) =>
          prev.map((p) => p.id === projectId ? { ...p, stage } : p),
        );
        setFeedback("");
        setSelected(null);
      }
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <div className="pt-4 pb-8 md:pb-12 flex flex-col gap-2">
        <BracketLabel variant="default">{t("dashboard.projects.badge")}</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight">
          {t("dashboard.projects.heading")}
        </h1>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <p className="font-body text-sm text-text-secondary">{t("dashboard.projects.noProjects")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {projects.map((p) => {
            const stageIdx = STAGES.findIndex((s) => s.key === p.stage);
            const stageColor = STAGES[stageIdx]?.color ?? "#555";
            return (
              <div
                key={p.id}
                onClick={() => setSelected(p)}
                className="p-4 md:p-6 bg-bg-card border border-bg-border hover:border-bg-border/80 cursor-pointer transition-colors duration-200"
              >
                <div className="flex items-start justify-between gap-4 mb-6">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-base font-semibold text-text-primary break-words">{p.solution_name}</h2>
                    {p.stage_description && (
                      <p className="font-body text-xs text-text-secondary mt-1">{p.stage_description}</p>
                    )}
                  </div>
                  <span
                    className="font-mono text-[10px] tracking-widest uppercase shrink-0 px-2 py-1 border"
                    style={{ color: stageColor, borderColor: `${stageColor}40` }}
                  >
                    {p.stage.replace("_", " ")}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="flex items-center gap-2">
                  {STAGES.map((s, i) => (
                    <div key={s.key} className="flex items-center gap-2 flex-1">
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

                {p.stage === "client_review" && (
                  <div className="mt-4 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
                    <textarea
                      value={selected?.id === p.id ? feedback : ""}
                      onChange={(e) => { setSelected(p); setFeedback(e.target.value); }}
                      placeholder={t("dashboard.projects.feedbackPlaceholder")}
                      rows={2}
                      className="bg-bg-base border border-bg-border focus:border-cyan-primary/60 outline-none px-3 py-2 font-body text-base text-text-primary placeholder:text-text-muted transition-colors resize-none w-full"
                    />
                    <div className="flex gap-3 flex-wrap">
                      <Button
                        variant="filled" size="sm"
                        onClick={() => void handleApproval(p.id, true)}
                        disabled={approving}
                      >
                        {approving ? t("dashboard.projects.approving") : t("dashboard.projects.approve")}
                      </Button>
                      <Button
                        variant="outlined" size="sm"
                        onClick={() => { setSelected(p); void handleApproval(p.id, false); }}
                        disabled={approving}
                      >
                        {t("dashboard.projects.requestChanges")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Detail panel */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-bg-base/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-bg-surface border border-bg-border p-6 md:p-8 max-w-md w-full max-h-[90vh] overflow-y-auto flex flex-col gap-6"
          >
            <h2 className="font-display text-xl font-bold text-text-primary break-words">{selected.solution_name}</h2>
            {selected.stage_description && <p className="font-body text-sm text-text-secondary">{selected.stage_description}</p>}
            {selected.estimated_completion && (
              <div className="font-mono text-[10px] text-text-muted tracking-widest">
                {t("dashboard.projects.estCompletion")} {new Date(selected.estimated_completion).toLocaleDateString()}
              </div>
            )}
            <button onClick={() => setSelected(null)} className="font-mono text-xs text-text-muted hover:text-text-primary tracking-widest uppercase min-h-[44px] self-start px-2">
              {t("dashboard.projects.close")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
