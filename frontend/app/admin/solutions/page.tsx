"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import type { SolutionAssignment, AssignmentStatus, BillingCycle } from "@/lib/types/entities";

/* ── Types ───────────────────────────────────────────────────── */
interface Solution {
  id: string;
  slug: string;
  category: string;
  title_en: string;
  complexity_rating: number;
  pricing_from: number | null;
  is_featured: boolean;
  is_published: boolean;
}

interface AssignmentRow extends Omit<SolutionAssignment, "solution" | "client"> {
  solution?: { id: string; title_en: string; slug: string; category: string } | null;
  client?:   { id: string; full_name: string; company_name: string | null } | null;
  project?:  {
    id: string; solution_name: string; stage: string;
    developer: { id: string; full_name: string } | null;
    deadline: string | null;
  } | null;
}

interface AdminClient { id: string; full_name: string; company_name: string | null }
interface Developer   { id: string; full_name: string }

/* ── Constants ────────────────────────────────────────────────── */
const CYCLE_LABEL: Record<BillingCycle, string> = {
  monthly: "Monthly", annual: "Annual", one_time: "One-time",
};

const ASSIGNMENT_STATUS_STYLE: Record<AssignmentStatus, string> = {
  active:    "text-cyan-primary  border-cyan-primary/30  bg-cyan-primary/5",
  paused:    "text-yellow-400    border-yellow-400/30    bg-yellow-400/5",
  cancelled: "text-text-muted    border-bg-border",
};

const STAGE_COLOR: Record<string, string> = {
  development:   "#60a5fa",
  testing:       "#facc15",
  client_review: "#fb923c",
  live:          "#00d4d0",
  maintenance:   "#a0a0a0",
};

const inputCls = "w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors";

/* ── Helpers ─────────────────────────────────────────────────── */
function fmtDate(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
}
function fmtAMD(n: number) { return `${n.toLocaleString()} AMD`; }

/* ── Component ────────────────────────────────────────────────── */
export default function AdminSolutionsPage() {
  const router = useRouter();

  const [solutions,    setSolutions]    = useState<Solution[]>([]);
  const [assignments,  setAssignments]  = useState<AssignmentRow[]>([]);
  const [clients,      setClients]      = useState<AdminClient[]>([]);
  const [developers,   setDevelopers]   = useState<Developer[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [search,       setSearch]       = useState("");
  const [error,        setError]        = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Expanded solution id
  const [expanded, setExpanded] = useState<string | null>(null);

  // Per-solution assignment form state
  const [assignForm, setAssignForm] = useState<{
    solution_id: string;
    client_id: string;
    billing_cycle: BillingCycle;
    price_amd: string;
    create_project: boolean;
    developer_id: string;
  }>({ solution_id: "", client_id: "", billing_cycle: "monthly", price_amd: "", create_project: false, developer_id: "" });
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignErr,    setAssignErr]    = useState<string | null>(null);
  const [showAssignForm, setShowAssignForm] = useState<string | null>(null); // solution_id

  // Invoice generation
  const [invoicing, setInvoicing] = useState<string | null>(null); // assignment id

  // Project edit state (inline per assignment)
  const [editingProject, setEditingProject] = useState<string | null>(null); // assignment id
  const [projectEdit, setProjectEdit] = useState<{
    stage: string; developer_id: string; deadline: string;
  }>({ stage: "", developer_id: "", deadline: "" });
  const [projectSaving, setProjectSaving] = useState(false);

  const load = useCallback(() => {
    // Cancel any in-flight request from a previous render (prevents stale state on navigation)
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setLoading(true);
    setError(null);
    const q = search ? `?q=${encodeURIComponent(search)}` : "";

    // Load solutions first (renders the list), then secondary data in parallel
    fetch(`/api/admin/solutions${q}`, { signal: ctrl.signal })
      .then(r => r.json())
      .then((s: unknown) => {
        setSolutions(Array.isArray(s) ? s as Solution[] : []);
        setLoading(false);
      })
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        setError(e.message);
        setLoading(false);
      });

    // Secondary data loads in background — doesn't block initial render
    Promise.all([
      fetch("/api/admin/solution-assignments", { signal: ctrl.signal }).then(r => r.json()),
      fetch("/api/admin/clients-list", { signal: ctrl.signal }).then(r => r.json()),
      fetch("/api/admin/developers", { signal: ctrl.signal }).then(r => r.json()),
    ]).then(([a, c, d]) => {
      setAssignments(Array.isArray(a) ? a as AssignmentRow[] : []);
      setClients(Array.isArray(c) ? c as AdminClient[]   : []);
      setDevelopers(Array.isArray(d) ? d as Developer[]    : []);
    }).catch((e: Error) => { if (e.name !== "AbortError") console.error(e); });
  }, [search]);

  useEffect(() => { load(); }, [load]);

  /* ── Assignment for a given solution ─────────────────────── */
  function assignmentsFor(solutionId: string) {
    return assignments.filter(a => a.solution_id === solutionId);
  }

  /* ── Create assignment ───────────────────────────────────── */
  async function createAssignment() {
    if (!assignForm.client_id) { setAssignErr("Select a client."); return; }
    setAssignSaving(true);
    setAssignErr(null);
    try {
      const res = await fetch("/api/admin/solution-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          solution_id:    assignForm.solution_id,
          client_id:      assignForm.client_id,
          billing_cycle:  assignForm.billing_cycle,
          price_amd:      assignForm.price_amd ? Number(assignForm.price_amd) : 0,
          create_project: assignForm.create_project,
          developer_id:   assignForm.create_project ? assignForm.developer_id || null : null,
        }),
      });
      if (!res.ok) {
        const d = await res.json() as { error?: string };
        throw new Error(d.error ?? `HTTP ${res.status}`);
      }
      setShowAssignForm(null);
      load();
    } catch (e) {
      setAssignErr((e as Error).message);
    } finally {
      setAssignSaving(false);
    }
  }

  /* ── Update assignment status ───────────────────────────── */
  async function updateAssignmentStatus(id: string, status: AssignmentStatus) {
    await fetch(`/api/admin/solution-assignments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setAssignments(prev => prev.map(a => a.id === id ? { ...a, status } : a));
  }

  /* ── Generate invoice ────────────────────────────────────── */
  async function generateInvoice(assignmentId: string) {
    setInvoicing(assignmentId);
    try {
      const res = await fetch(`/api/admin/solution-assignments/${assignmentId}/invoice`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await res.json() as { error?: string };
      if (!res.ok) { alert(d.error ?? "Failed to generate invoice"); return; }
      alert("Invoice generated and sent to client.");
      load();
    } finally {
      setInvoicing(null);
    }
  }

  /* ── Save project edit ────────────────────────────────────── */
  async function saveProjectEdit(projectId: string) {
    setProjectSaving(true);
    try {
      const res = await fetch(`/api/admin/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage:       projectEdit.stage || undefined,
          developer_id: projectEdit.developer_id || null,
          deadline:    projectEdit.deadline || null,
        }),
      });
      if (!res.ok) { alert("Failed to update project"); return; }
      setEditingProject(null);
      load();
    } finally {
      setProjectSaving(false);
    }
  }

  const filteredSolutions = solutions.filter(s =>
    !search || s.title_en.toLowerCase().includes(search.toLowerCase()),
  );

  /* ── Summary counts ───────────────────────────────────────── */
  const activeAssignments = assignments.filter(a => a.status === "active").length;
  const linkedProjects    = assignments.filter(a => a.project_id).length;

  return (
    <div className="p-4 md:p-8">
      {/* ── Header ─────────────────────────────────────────── */}
      <div className="pt-4 pb-8 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <BracketLabel variant="default">Admin</BracketLabel>
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">
            Solutions
          </h1>
          <p className="font-mono text-[10px] text-text-muted tracking-widest mt-1">
            Catalog · Client Assignments · Projects
          </p>
        </div>
        <Button variant="filled" size="sm" onClick={() => router.push("/admin/solutions/new")}>
          + New Solution
        </Button>
      </div>

      {/* ── Summary strip ──────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4 sm:gap-6 mb-6 pb-6 border-b border-bg-border">
        {[
          { label: "Solutions",          value: solutions.length,    color: "text-text-primary" },
          { label: "Active Assignments", value: activeAssignments,   color: "text-cyan-primary" },
          { label: "Linked Projects",    value: linkedProjects,      color: "text-violet-400"   },
        ].map(({ label, value, color }) => (
          <div key={label} className="flex flex-col gap-0.5">
            <span className={`font-mono text-2xl font-black ${color}`}>{value}</span>
            <span className="font-mono text-[9px] sm:text-[10px] text-text-muted tracking-widest uppercase">{label}</span>
          </div>
        ))}
      </div>

      {/* ── Search ─────────────────────────────────────────── */}
      <div className="mb-6">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search solutions…"
          className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted w-full sm:w-72 transition-colors"
        />
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* ── Solutions list ─────────────────────────────────── */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : filteredSolutions.length === 0 ? (
        <div className="border border-dashed border-bg-border py-16 text-center">
          <div className="font-mono text-xs text-text-muted">No solutions yet</div>
          <div className="font-mono text-[10px] text-text-muted opacity-60 mt-1">
            Click &quot;+ New Solution&quot; to create one
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filteredSolutions.map(sol => {
            const solAssignments = assignmentsFor(sol.id);
            const isExpanded     = expanded === sol.id;

            return (
              <div key={sol.id} className={`border transition-colors ${isExpanded ? "border-cyan-primary/30 bg-bg-card" : "border-bg-border hover:border-bg-border/80"}`}>

                {/* ── Solution row ───────────────────────── */}
                <div
                  className="flex flex-wrap items-center gap-2 sm:gap-4 px-3 sm:px-4 py-3 cursor-pointer select-none"
                  onClick={() => setExpanded(isExpanded ? null : sol.id)}
                >
                  {/* Expand chevron */}
                  <span className={`font-mono text-xs text-text-muted shrink-0 transition-transform duration-150 ${isExpanded ? "rotate-90" : ""}`}>
                    ▶
                  </span>

                  {/* Title */}
                  <div className="flex-1 min-w-0 basis-full sm:basis-0">
                    <div className="flex items-center gap-2">
                      <span className="font-body text-sm text-text-primary font-medium truncate">
                        {sol.title_en}
                      </span>
                      {sol.is_featured && (
                        <span className="font-mono text-[8px] text-cyan-primary border border-cyan-primary/30 px-1 py-0.5 shrink-0">
                          FEATURED
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-text-muted uppercase tracking-wide">
                      {sol.category}
                    </span>
                  </div>

                  {/* Complexity dots */}
                  <div className="flex gap-0.5 shrink-0">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className={`size-1.5 rounded-full ${i < (sol.complexity_rating ?? 0) ? "bg-cyan-primary" : "bg-bg-border"}`} />
                    ))}
                  </div>

                  {/* Price */}
                  <span className="font-mono text-xs text-text-secondary sm:w-28 shrink-0 sm:text-right">
                    {sol.pricing_from ? fmtAMD(sol.pricing_from) : "Custom"}
                  </span>

                  {/* Status */}
                  <span className={`font-mono text-[9px] border px-1.5 py-0.5 shrink-0 ${sol.is_published ? "text-green-400 border-green-500/30" : "text-text-muted border-bg-border"}`}>
                    {sol.is_published ? "Published" : "Draft"}
                  </span>

                  {/* Assignment badge */}
                  <span className={`font-mono text-[9px] border px-1.5 py-0.5 shrink-0 ${
                    solAssignments.length > 0
                      ? "text-cyan-primary border-cyan-primary/30"
                      : "text-text-muted border-bg-border"
                  }`}>
                    {solAssignments.length} client{solAssignments.length !== 1 ? "s" : ""}
                  </span>

                  {/* Actions */}
                  <div className="flex items-center gap-3 shrink-0 ml-auto" onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() => router.push(`/admin/solutions/${sol.id}/edit`)}
                      className="font-mono text-[10px] text-cyan-primary/70 hover:text-cyan-primary tracking-widest uppercase transition-colors min-h-[32px] px-2"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => router.push(`/solutions/${sol.slug}`)}
                      className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors min-h-[32px] px-2"
                    >
                      View
                    </button>
                  </div>
                </div>

                {/* ── Expanded panel ─────────────────────── */}
                {isExpanded && (
                  <div className="border-t border-bg-border/60 px-3 sm:px-6 py-5 flex flex-col gap-5">

                    {/* ── Assignments section ───────────────── */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                          Client Assignments ({solAssignments.length})
                        </span>
                        <button
                          onClick={() => {
                            setShowAssignForm(showAssignForm === sol.id ? null : sol.id);
                            setAssignForm(p => ({ ...p, solution_id: sol.id, client_id: "", price_amd: "" }));
                            setAssignErr(null);
                          }}
                          className="font-mono text-[10px] text-cyan-primary hover:text-cyan-primary/80 tracking-widest uppercase transition-colors"
                        >
                          {showAssignForm === sol.id ? "Cancel" : "+ Assign to Client"}
                        </button>
                      </div>

                      {/* Inline assign form */}
                      {showAssignForm === sol.id && (
                        <div className="mb-4 p-4 border border-cyan-primary/20 bg-bg-base flex flex-col gap-3">
                          {assignErr && (
                            <span className="font-mono text-[10px] text-red-400">{assignErr}</span>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="flex flex-col gap-1 sm:col-span-2 md:col-span-2">
                              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Client *</label>
                              <select
                                value={assignForm.client_id}
                                onChange={e => setAssignForm(p => ({ ...p, client_id: e.target.value }))}
                                className={inputCls}
                              >
                                <option value="">— select client —</option>
                                {clients.map(c => (
                                  <option key={c.id} value={c.id}>
                                    {c.full_name}{c.company_name ? ` (${c.company_name})` : ""}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Billing</label>
                              <select
                                value={assignForm.billing_cycle}
                                onChange={e => setAssignForm(p => ({ ...p, billing_cycle: e.target.value as BillingCycle }))}
                                className={inputCls}
                              >
                                <option value="monthly">Monthly</option>
                                <option value="annual">Annual</option>
                                <option value="one_time">One-time</option>
                              </select>
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Price (AMD)</label>
                              <input
                                type="number" min={0}
                                value={assignForm.price_amd}
                                onChange={e => setAssignForm(p => ({ ...p, price_amd: e.target.value }))}
                                className={inputCls}
                                placeholder={sol.pricing_from ? String(sol.pricing_from) : "0"}
                              />
                            </div>
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={assignForm.create_project}
                              onChange={e => setAssignForm(p => ({ ...p, create_project: e.target.checked }))}
                              className="accent-cyan-500 size-3.5"
                            />
                            <span className="font-mono text-[10px] text-text-muted tracking-wide">
                              Auto-create a project in the Developer panel
                            </span>
                          </label>
                          {assignForm.create_project && (
                            <div className="flex flex-col gap-1">
                              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Assign Developer</label>
                              <select
                                value={assignForm.developer_id}
                                onChange={e => setAssignForm(p => ({ ...p, developer_id: e.target.value }))}
                                className={inputCls}
                              >
                                <option value="">— select developer —</option>
                                {developers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                              </select>
                            </div>
                          )}
                          <div>
                            <Button variant="filled" size="sm" onClick={() => void createAssignment()} disabled={assignSaving}>
                              {assignSaving ? "Creating…" : "Create Assignment"}
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Assignment rows */}
                      {solAssignments.length === 0 ? (
                        <p className="font-mono text-[10px] text-text-muted italic">
                          No clients assigned yet.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {solAssignments.map(a => {
                            const client  = a.client  as { full_name?: string; company_name?: string | null } | null;
                            const project = a.project as {
                              id: string; stage: string;
                              developer: { full_name?: string } | null;
                              deadline: string | null;
                            } | null;
                            const isEditingProj = editingProject === a.id;

                            return (
                              <div key={a.id} className="border border-bg-border bg-bg-surface">

                                {/* Assignment summary row */}
                                <div className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 flex-wrap">
                                  {/* Client */}
                                  <div className="flex flex-col gap-0 min-w-[120px] basis-full sm:basis-auto">
                                    <span className="font-body text-xs text-text-primary font-medium">
                                      {client?.full_name ?? "—"}
                                    </span>
                                    {client?.company_name && (
                                      <span className="font-mono text-[9px] text-text-muted">{client.company_name}</span>
                                    )}
                                  </div>

                                  {/* Billing */}
                                  <span className="font-mono text-[10px] text-text-muted sm:w-16">
                                    {CYCLE_LABEL[a.billing_cycle]}
                                  </span>

                                  {/* Price */}
                                  <span className="font-mono text-xs text-text-primary font-medium sm:w-28">
                                    {fmtAMD(a.price_amd)}
                                  </span>

                                  {/* Status selector */}
                                  <select
                                    value={a.status}
                                    onChange={e => void updateAssignmentStatus(a.id, e.target.value as AssignmentStatus)}
                                    className={`font-mono text-[9px] border px-2 py-0.5 outline-none bg-transparent cursor-pointer tracking-widest uppercase ${ASSIGNMENT_STATUS_STYLE[a.status]}`}
                                  >
                                    <option value="active">Active</option>
                                    <option value="paused">Paused</option>
                                    <option value="cancelled">Cancelled</option>
                                  </select>

                                  {/* Next billing */}
                                  <span className="font-mono text-[10px] text-text-muted sm:flex-1">
                                    Next bill: {fmtDate(a.next_billing_date)}
                                  </span>

                                  {/* Invoice action */}
                                  <button
                                    onClick={() => void generateInvoice(a.id)}
                                    disabled={invoicing === a.id || a.status === "cancelled"}
                                    className="font-mono text-[10px] text-cyan-primary hover:text-cyan-primary/70 tracking-widest uppercase transition-colors disabled:opacity-30 min-h-[32px] ml-auto sm:ml-0"
                                  >
                                    {invoicing === a.id ? "…" : "Invoice"}
                                  </button>
                                </div>

                                {/* ── Project sub-row ──────────────────── */}
                                {a.project_id ? (
                                  <div className="border-t border-bg-border/60 px-3 sm:px-4 py-2.5 bg-bg-base/50 flex items-center gap-2 sm:gap-3 flex-wrap">
                                    <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase shrink-0">
                                      Project
                                    </span>

                                    {isEditingProj ? (
                                      <>
                                        <select
                                          value={projectEdit.stage}
                                          onChange={e => setProjectEdit(p => ({ ...p, stage: e.target.value }))}
                                          className="bg-bg-card border border-bg-border text-text-primary font-mono text-[10px] px-2 py-0.5 outline-none"
                                        >
                                          {["development", "testing", "client_review", "live", "maintenance"].map(s => (
                                            <option key={s} value={s}>{s.replace("_", " ")}</option>
                                          ))}
                                        </select>

                                        <select
                                          value={projectEdit.developer_id}
                                          onChange={e => setProjectEdit(p => ({ ...p, developer_id: e.target.value }))}
                                          className="bg-bg-card border border-bg-border text-text-primary font-mono text-[10px] px-2 py-0.5 outline-none"
                                        >
                                          <option value="">— no developer —</option>
                                          {developers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                                        </select>

                                        <input
                                          type="date"
                                          value={projectEdit.deadline}
                                          onChange={e => setProjectEdit(p => ({ ...p, deadline: e.target.value }))}
                                          className="bg-bg-card border border-bg-border text-text-primary font-mono text-[10px] px-2 py-0.5 outline-none"
                                        />

                                        <button
                                          onClick={() => project && void saveProjectEdit(a.project_id!)}
                                          disabled={projectSaving}
                                          className="font-mono text-[10px] text-cyan-primary hover:text-cyan-primary/70 tracking-widest uppercase transition-colors"
                                        >
                                          {projectSaving ? "…" : "Save"}
                                        </button>
                                        <button
                                          onClick={() => setEditingProject(null)}
                                          className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase"
                                        >
                                          Cancel
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        {/* Stage badge */}
                                        <span
                                          className="font-mono text-[9px] border px-1.5 py-0.5 tracking-widest uppercase shrink-0"
                                          style={{
                                            color: STAGE_COLOR[project?.stage ?? ""] ?? "#555",
                                            borderColor: `${STAGE_COLOR[project?.stage ?? ""] ?? "#555"}40`,
                                          }}
                                        >
                                          {(project?.stage ?? "—").replace("_", " ")}
                                        </span>

                                        {/* Developer */}
                                        {project?.developer ? (
                                          <span className="font-mono text-[10px] text-violet-400/80">
                                            {(project.developer as { full_name?: string }).full_name}
                                          </span>
                                        ) : (
                                          <span className="font-mono text-[10px] text-text-muted italic">unassigned</span>
                                        )}

                                        {/* Deadline */}
                                        {project?.deadline && (
                                          <span className="font-mono text-[10px] text-text-muted">
                                            Due {fmtDate(project.deadline)}
                                          </span>
                                        )}

                                        <button
                                          onClick={() => {
                                            setEditingProject(a.id);
                                            setProjectEdit({
                                              stage:        project?.stage ?? "development",
                                              developer_id: (project?.developer as { id?: string } | null)?.id ?? "",
                                              deadline:     project?.deadline ?? "",
                                            });
                                          }}
                                          className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors ml-auto"
                                        >
                                          Edit →
                                        </button>
                                      </>
                                    )}
                                  </div>
                                ) : (
                                  <div className="border-t border-bg-border/60 px-3 sm:px-4 py-2 bg-bg-base/30 flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">
                                      No project linked
                                    </span>
                                    <button
                                      onClick={async () => {
                                        // Create a project for this existing assignment
                                        const clientObj = a.client as { full_name?: string } | null;
                                        const res = await fetch("/api/admin/projects", {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({
                                            client_id:      a.client_id,
                                            solution_name:  sol.title_en,
                                            stage:          "development",
                                            assignment_id:  a.id,
                                            stage_description: `Project for ${clientObj?.full_name ?? "client"}`,
                                          }),
                                        });
                                        if (res.ok) {
                                          const proj = await res.json() as { id: string };
                                          // Link project back to assignment
                                          await fetch(`/api/admin/solution-assignments/${a.id}`, {
                                            method: "PATCH",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({ project_id: proj.id }),
                                          });
                                          load();
                                        }
                                      }}
                                      className="font-mono text-[10px] text-cyan-primary hover:text-cyan-primary/70 tracking-widest uppercase transition-colors"
                                    >
                                      + Create Project
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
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
