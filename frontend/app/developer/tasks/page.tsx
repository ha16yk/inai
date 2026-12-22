"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import { BracketLabel } from "@/components/ui/BracketLabel";

interface DevTask {
  id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high";
  due_date: string | null;
  assigned_by: string | null;
  created_at: string;
}

interface ClientTask {
  id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high";
  due_date: string | null;
  profiles: { full_name: string | null; email: string } | null;
}

const P_STYLE: Record<string, string> = {
  high:   "border-red-500/40 text-red-400 bg-red-500/5",
  medium: "border-yellow-400/40 text-yellow-400 bg-yellow-400/5",
  low:    "border-bg-border text-text-muted",
};

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── Personal task card ─────────────────────────────────────────────────────────
function TaskCard({
  task,
  onStatus,
  onDelete,
  updating,
}: {
  task: DevTask;
  onStatus: (id: string, s: DevTask["status"]) => void;
  onDelete: (id: string) => void;
  updating: string | null;
}) {
  const t = useT();
  const overdue = task.due_date && new Date(task.due_date) < new Date() && task.status !== "done";
  const NEXT: Record<DevTask["status"], DevTask["status"] | null> = { todo: "in_progress", in_progress: "review", review: "done", done: null };
  const NEXT_LABEL: Record<DevTask["status"], string> = {
    todo: t("developer.tasks.taskActions.start"),
    in_progress: t("developer.tasks.taskActions.review"),
    review: t("developer.tasks.taskActions.markDone"),
    done: "",
  };
  const next = NEXT[task.status];

  return (
    <div className={`p-4 bg-bg-card border flex flex-col gap-2 ${
      task.status === "done" ? "border-green-500/20 opacity-60" : "border-bg-border"
    }`}>
      <div className="flex items-start gap-2 flex-wrap">
        <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${P_STYLE[task.priority]}`}>
          {task.priority}
        </span>
        {task.due_date && (
          <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${
            overdue ? "border-red-500/30 text-red-400" : "border-bg-border text-text-muted"
          }`}>
            {overdue ? `${t("developer.tasks.overdue")} · ` : ""}{new Date(task.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </span>
        )}
        <span className="font-mono text-[8px] text-text-muted ml-auto shrink-0">{timeAgo(task.created_at)}</span>
      </div>
      <p className="font-body text-sm text-text-primary font-medium leading-snug">{task.title}</p>
      {task.description && (
        <p className="font-body text-xs text-text-muted leading-relaxed line-clamp-2">{task.description}</p>
      )}
      <div className="flex gap-2 mt-1">
        {next && (
          <button
            disabled={updating === task.id}
            onClick={() => onStatus(task.id, next)}
            className={`font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border transition-colors disabled:opacity-40 ${
              next === "done"
                ? "border-green-500/40 text-green-400 hover:bg-green-500/10"
                : "border-violet-400/40 text-violet-400 hover:bg-violet-400/10"
            }`}
          >
            {updating === task.id ? "…" : NEXT_LABEL[task.status]}
          </button>
        )}
        <button
          onClick={() => onDelete(task.id)}
          className="font-mono text-[9px] uppercase tracking-widest px-2 py-1.5 border border-bg-border text-text-muted hover:text-red-400 hover:border-red-500/30 transition-colors ml-auto"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

interface TaskChatMsg {
  id: string;
  sender_role: "admin" | "client" | "developer";
  content: string;
  created_at: string;
  profiles: { full_name: string | null } | null;
}

function tAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now"; if (m < 60) return `${m}m`; return `${Math.floor(m/60)}h`;
}

// ── Client task card with inline chat ─────────────────────────────────────────
function ClientTaskCard({
  task,
  onStatus,
  updating,
}: {
  task: ClientTask;
  onStatus: (id: string, s: ClientTask["status"]) => void;
  updating: string | null;
}) {
  const t = useT();
  const [showChat, setShowChat] = useState(false);
  const [msgs, setMsgs]         = useState<TaskChatMsg[]>([]);
  const [msgsLoaded, setMsgsLoaded] = useState(false);
  const [input, setInput]       = useState("");
  const [sending, setSending]   = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showChat || msgsLoaded) return;
    fetch(`/api/developer/client-tasks/${task.id}/messages`)
      .then(r => r.json())
      .then(d => { setMsgs(Array.isArray(d) ? d : []); setMsgsLoaded(true); })
      .catch(() => setMsgsLoaded(true));
  }, [showChat, task.id, msgsLoaded]);

  useEffect(() => {
    if (showChat) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
  }, [msgs, showChat]);

  // Realtime messages
  useEffect(() => {
    if (!showChat) return;
    const supabase = createClient();
    const ch = supabase.channel(`dev-task-chat:${task.id}`)
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "task_messages", filter: `task_id=eq.${task.id}` },
        (payload: unknown) => {
          const m = (payload as { new: TaskChatMsg }).new;
          setMsgs(p => p.some(x => x.id === m.id) ? p : [...p, m]);
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
        })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [showChat, task.id]);

  async function sendMsg() {
    if (!input.trim() || sending) return;
    setSending(true);
    const r = await fetch(`/api/developer/client-tasks/${task.id}/messages`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: input.trim() }),
    });
    if (r.ok) { const m = await r.json() as TaskChatMsg; setMsgs(p => [...p, m]); setInput(""); }
    setSending(false);
  }

  const overdue = task.due_date && new Date(task.due_date) < new Date() && task.status !== "done";
  const NEXT: Record<ClientTask["status"], ClientTask["status"] | null> = {
    todo: "in_progress", in_progress: "review", review: "done", done: null,
  };
  const NEXT_LABEL: Record<ClientTask["status"], string> = {
    todo: t("developer.tasks.taskActions.start"),
    in_progress: t("developer.tasks.taskActions.sendForReview"),
    review: t("developer.tasks.taskActions.markDone"),
    done: "",
  };
  const S_STYLE: Record<string, string> = {
    todo:        "border-bg-border text-text-muted",
    in_progress: "border-cyan-primary/40 text-cyan-primary",
    review:      "border-orange-400/40 text-orange-400",
    done:        "border-green-500/40 text-green-400",
  };

  return (
    <div className={`bg-bg-card border border-cyan-primary/10 flex flex-col ${task.status === "done" ? "opacity-60" : ""}`}>
      <div className="p-4 flex flex-col gap-2">
        <div className="flex items-start gap-2 flex-wrap">
          <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${S_STYLE[task.status]}`}>
            {task.status.replace("_", " ")}
          </span>
          <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${P_STYLE[task.priority]}`}>
            {task.priority}
          </span>
          {task.profiles && (
            <span className="font-mono text-[8px] text-cyan-primary/70 border border-cyan-primary/20 px-1.5 py-0.5 shrink-0">
              {task.profiles.full_name ?? task.profiles.email}
            </span>
          )}
          {task.due_date && (
            <span className={`font-mono text-[8px] border px-1.5 py-0.5 shrink-0 ${overdue ? "border-red-500/30 text-red-400" : "border-bg-border text-text-muted"}`}>
              {overdue ? t("developer.tasks.overdue") : new Date(task.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
          )}
        </div>
        <p className="font-body text-sm text-text-primary font-medium leading-snug">{task.title}</p>
        {task.description && (
          <p className="font-body text-xs text-text-muted leading-relaxed line-clamp-2">{task.description}</p>
        )}
        <div className="flex gap-2 mt-1 flex-wrap">
          {NEXT[task.status] && (
            <button
              disabled={updating === task.id}
              onClick={() => onStatus(task.id, NEXT[task.status]!)}
              className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10 transition-colors disabled:opacity-40"
            >
              {updating === task.id ? "…" : NEXT_LABEL[task.status]}
            </button>
          )}
          <button
            onClick={() => setShowChat(v => !v)}
            className={`font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border transition-colors ${
              showChat
                ? "border-violet-400/40 bg-violet-400/10 text-violet-400"
                : "border-bg-border text-text-muted hover:text-text-primary"
            }`}
          >
            {showChat ? t("developer.tasks.hideChat") : t("developer.tasks.chat")}
          </button>
        </div>
      </div>

      {/* Inline chat */}
      {showChat && (
        <div className="border-t border-bg-border flex flex-col" style={{ maxHeight: 280 }}>
          <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-1.5" style={{ minHeight: 120, maxHeight: 200 }}>
            {!msgsLoaded ? (
              <div className="font-mono text-[9px] text-text-muted animate-pulse text-center py-3">{t("developer.tasks.loadingMessages")}</div>
            ) : msgs.length === 0 ? (
              <div className="font-mono text-[9px] text-text-muted text-center py-3 opacity-60">{t("developer.tasks.noMessages")}</div>
            ) : (
              msgs.map(m => (
                <div key={m.id} className={`flex flex-col ${m.sender_role === "developer" ? "items-end" : "items-start"}`}>
                  <div className="font-mono text-[7px] text-text-muted px-1 mb-0.5">
                    {m.sender_role === "developer" ? t("developer.adminChat.you") : m.profiles?.full_name ?? m.sender_role} · {tAgo(m.created_at)}
                  </div>
                  <div className={`max-w-[85%] px-2.5 py-1.5 font-body text-xs leading-relaxed ${
                    m.sender_role === "developer"
                      ? "bg-violet-400/20 border border-violet-400/30 text-text-primary"
                      : "bg-bg-base border border-bg-border text-text-primary"
                  }`}>
                    {m.content}
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>
          <div className="px-3 py-2 border-t border-bg-border flex gap-2 shrink-0">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && !e.shiftKey && void sendMsg()}
              placeholder={t("developer.tasks.messageClient")}
              className="flex-1 bg-bg-base border border-bg-border px-2.5 py-1.5 font-body text-xs text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted"
            />
            <button onClick={() => void sendMsg()} disabled={sending || !input.trim()}
              className="shrink-0 px-2.5 py-1.5 bg-violet-400 text-bg-base font-mono text-[9px] tracking-widest uppercase disabled:opacity-40 hover:bg-violet-300 transition-colors">
              →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface AssignedClient {
  id: string;
  full_name: string | null;
  email: string;
  company_name: string | null;
}

// ══════════════════════════════════════════════════════════════════════════════
export default function DeveloperTasksPage() {
  const { user } = useAuth();
  const t = useT();

  const KANBAN_COLS: { status: DevTask["status"]; label: string; color: string }[] = [
    { status: "todo",        label: t("developer.tasks.filters.todo"),   color: "#6b7280" },
    { status: "in_progress", label: t("developer.tasks.filters.active"), color: "#8b5cf6" },
    { status: "review",      label: t("developer.tasks.taskActions.review"), color: "#f59e0b" },
    { status: "done",        label: t("developer.tasks.filters.done"),   color: "#34d399" },
  ];

  const [myTasks,        setMyTasks]        = useState<DevTask[]>([]);
  const [clientTasks,    setClientTasks]    = useState<ClientTask[]>([]);
  const [assignedClients, setAssignedClients] = useState<AssignedClient[]>([]);
  const [loading,        setLoading]        = useState(true);
  const [tab,            setTab]            = useState<"personal" | "client">("personal");
  const [filter,         setFilter]         = useState<"all" | DevTask["status"]>("all");
  const [kanban,         setKanban]         = useState(false);
  const [dragId,         setDragId]         = useState<string | null>(null);
  const [dragOver,       setDragOver]       = useState<DevTask["status"] | null>(null);
  const [updating,       setUpdating]       = useState<string | null>(null);
  const [showForm,       setShowForm]       = useState(false);
  const [showClientForm, setShowClientForm] = useState(false);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [savingClient,   setSavingClient]   = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const clientTitleRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    title: "", description: "", priority: "medium" as DevTask["priority"], due_date: "",
  });
  const [clientForm, setClientForm] = useState({
    client_id: "", title: "", description: "", priority: "medium" as DevTask["priority"], due_date: "",
  });

  useEffect(() => {
    Promise.all([
      fetch("/api/developer/tasks").then(r => r.json()),
      fetch("/api/developer/client-tasks").then(r => r.json()),
      fetch("/api/developer/clients").then(r => r.json()),
    ]).then(([mt, ct, cl]) => {
      setMyTasks(Array.isArray(mt) ? mt : []);
      setClientTasks(Array.isArray(ct) ? ct : []);
      setAssignedClients(Array.isArray(cl) ? cl : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  // Realtime for developer_tasks
  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    const ch = supabase.channel("dev-tasks-rt")
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "developer_tasks",
        filter: `developer_id=eq.${user.id}` },
        (payload: { new: DevTask }) => setMyTasks(prev => [payload.new, ...prev]),
      )
      .on("postgres_changes" as const, { event: "UPDATE", schema: "public", table: "developer_tasks",
        filter: `developer_id=eq.${user.id}` },
        (payload: { new: DevTask }) => setMyTasks(prev => prev.map(t => t.id === payload.new.id ? payload.new : t)),
      )
      .on("postgres_changes" as const, { event: "DELETE", schema: "public", table: "developer_tasks" },
        (payload: unknown) => {
          const id = (payload as { old?: { id?: string } }).old?.id;
          if (id) setMyTasks(prev => prev.filter(t => t.id !== id));
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user]);

  // Realtime for client_tasks
  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    const ch = supabase.channel("dev-client-tasks-rt")
      .on("postgres_changes" as const, { event: "UPDATE", schema: "public", table: "client_tasks" },
        (payload: { new: ClientTask }) => setClientTasks(prev => prev.map(t => t.id === payload.new.id ? { ...t, ...payload.new } : t)),
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user]);

  async function createTask() {
    if (!form.title.trim() || savingPersonal) return;
    setSavingPersonal(true);
    const r = await fetch("/api/developer/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, title: form.title.trim() }),
    });
    if (r.ok) {
      const t = await r.json() as DevTask;
      setMyTasks(prev => [t, ...prev]);
      setForm({ title: "", description: "", priority: "medium", due_date: "" });
      setShowForm(false);
    }
    setSavingPersonal(false);
  }

  async function createClientTask() {
    if (!clientForm.title.trim() || !clientForm.client_id || savingClient) return;
    setSavingClient(true);
    const r = await fetch("/api/developer/client-tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...clientForm, title: clientForm.title.trim() }),
    });
    if (r.ok) {
      const t = await r.json() as ClientTask;
      setClientTasks(prev => [t, ...prev]);
      setClientForm({ client_id: "", title: "", description: "", priority: "medium", due_date: "" });
      setShowClientForm(false);
    } else {
      const err = await r.json() as { error?: string };
      alert(err.error ?? "Failed to create task");
    }
    setSavingClient(false);
  }

  async function updateMyStatus(id: string, status: DevTask["status"]) {
    setUpdating(id);
    const res = await fetch(`/api/developer/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) setMyTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t));
    setUpdating(null);
  }

  async function deleteTask(id: string) {
    await fetch(`/api/developer/tasks/${id}`, { method: "DELETE" });
    setMyTasks(prev => prev.filter(t => t.id !== id));
  }

  async function updateClientStatus(id: string, status: ClientTask["status"]) {
    setUpdating(id);
    const res = await fetch("/api/developer/client-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) setClientTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t));
    setUpdating(null);
  }

  const filtered = tab === "personal"
    ? (filter === "all" ? myTasks : myTasks.filter(t => t.status === filter))
    : clientTasks;

  const counts = {
    todo:        myTasks.filter(t => t.status === "todo").length,
    in_progress: myTasks.filter(t => t.status === "in_progress").length,
    review:      myTasks.filter(t => t.status === "review").length,
    done:        myTasks.filter(t => t.status === "done").length,
  };


  return (
    <div className="p-8 max-w-5xl">
      <div className="pt-2 pb-6 flex items-start justify-between gap-4">
        <div>
          <BracketLabel variant="cyan">{t("developer.tasks.badge")}</BracketLabel>
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">{t("developer.tasks.heading")}</h1>
        </div>
        <div className="flex gap-2 mt-2">
          {tab === "personal" && (
            <button
              onClick={() => setKanban(v => !v)}
              className={`font-mono text-[10px] uppercase tracking-widest px-3 py-2.5 border transition-colors shrink-0 ${
                kanban
                  ? "border-violet-400/60 bg-violet-400/10 text-violet-400"
                  : "border-bg-border text-text-muted hover:text-text-primary"
              }`}
              title="Toggle kanban view"
            >
              {kanban ? t("developer.tasks.listView") : t("developer.tasks.kanbanView")}
            </button>
          )}
          {tab === "client" && assignedClients.length > 0 && (
            <button
              onClick={() => { setShowClientForm(v => !v); setTimeout(() => clientTitleRef.current?.focus(), 50); }}
              className="font-mono text-[10px] uppercase tracking-widest px-4 py-2.5 border border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10 transition-colors shrink-0"
            >
              {t("developer.tasks.addClientTask")}
            </button>
          )}
          <button
            onClick={() => { setShowForm(v => !v); setTimeout(() => titleRef.current?.focus(), 50); }}
            className="font-mono text-[10px] uppercase tracking-widest px-4 py-2.5 border border-violet-400/40 text-violet-400 hover:bg-violet-400/10 transition-colors shrink-0"
          >
              {t("developer.tasks.addTask")}
          </button>
        </div>
      </div>

      {/* New task form */}
      {showForm && (
        <div className="mb-6 p-5 border border-violet-400/20 bg-bg-surface flex flex-col gap-3">
          <div className="font-mono text-[9px] text-violet-400 uppercase tracking-widest">{t("developer.tasks.newPersonalTask")}</div>
          <input
            ref={titleRef}
            value={form.title}
            onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
            onKeyDown={e => e.key === "Enter" && void createTask()}
            placeholder={t("developer.tasks.taskTitlePlaceholder")}
            className="bg-bg-card border border-bg-border px-3 py-2 font-body text-sm text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted"
          />
          <textarea
            value={form.description}
            onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
            placeholder={t("developer.tasks.descriptionPlaceholder")}
            rows={2}
            className="bg-bg-card border border-bg-border px-3 py-2 font-body text-sm text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted resize-none"
          />
          <div className="flex gap-3 flex-wrap">
            <select
              value={form.priority}
              onChange={e => setForm(p => ({ ...p, priority: e.target.value as DevTask["priority"] }))}
              className="bg-bg-card border border-bg-border px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:border-violet-400/60"
            >
              <option value="low">{t("developer.tasks.priorities.low")}</option>
              <option value="medium">{t("developer.tasks.priorities.medium")}</option>
              <option value="high">{t("developer.tasks.priorities.high")}</option>
            </select>
            <input
              type="date"
              value={form.due_date}
              onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))}
              className="bg-bg-card border border-bg-border px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:border-violet-400/60"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => void createTask()}
              disabled={!form.title.trim() || savingPersonal}
              className="font-mono text-[10px] uppercase tracking-widest px-4 py-2 bg-violet-400 text-bg-base hover:bg-violet-300 transition-colors disabled:opacity-40"
            >
              {savingPersonal ? t("developer.tasks.saving") : t("developer.tasks.createTask")}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="font-mono text-[10px] uppercase tracking-widest px-4 py-2 border border-bg-border text-text-muted hover:text-text-primary transition-colors"
            >
              {t("developer.tasks.cancel")}
            </button>
          </div>
        </div>
      )}

      {/* New client task form */}
      {showClientForm && tab === "client" && (
        <div className="mb-6 p-5 border border-cyan-primary/20 bg-bg-surface flex flex-col gap-3">
          <div className="font-mono text-[9px] text-cyan-primary uppercase tracking-widest">{t("developer.tasks.newClientTask")}</div>
          <select
            value={clientForm.client_id}
            onChange={e => setClientForm(p => ({ ...p, client_id: e.target.value }))}
            className="bg-bg-card border border-bg-border px-3 py-2 font-body text-sm text-text-primary focus:outline-none focus:border-cyan-primary/60"
          >
            <option value="">{t("developer.tasks.selectClient")}</option>
            {assignedClients.map(c => (
              <option key={c.id} value={c.id}>
                {c.full_name ?? c.email}{c.company_name ? ` — ${c.company_name}` : ""}
              </option>
            ))}
          </select>
          <input
            ref={clientTitleRef}
            value={clientForm.title}
            onChange={e => setClientForm(p => ({ ...p, title: e.target.value }))}
            onKeyDown={e => e.key === "Enter" && void createClientTask()}
            placeholder={t("developer.tasks.taskTitlePlaceholder")}
            className="bg-bg-card border border-bg-border px-3 py-2 font-body text-sm text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
          />
          <textarea
            value={clientForm.description}
            onChange={e => setClientForm(p => ({ ...p, description: e.target.value }))}
            placeholder={t("developer.tasks.descriptionPlaceholder")}
            rows={2}
            className="bg-bg-card border border-bg-border px-3 py-2 font-body text-sm text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted resize-none"
          />
          <div className="flex gap-3 flex-wrap">
            <select
              value={clientForm.priority}
              onChange={e => setClientForm(p => ({ ...p, priority: e.target.value as DevTask["priority"] }))}
              className="bg-bg-card border border-bg-border px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:border-cyan-primary/60"
            >
              <option value="low">{t("developer.tasks.priorities.low")}</option>
              <option value="medium">{t("developer.tasks.priorities.medium")}</option>
              <option value="high">{t("developer.tasks.priorities.high")}</option>
            </select>
            <input
              type="date"
              value={clientForm.due_date}
              onChange={e => setClientForm(p => ({ ...p, due_date: e.target.value }))}
              className="bg-bg-card border border-bg-border px-3 py-2 font-mono text-xs text-text-primary focus:outline-none focus:border-cyan-primary/60"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => void createClientTask()}
              disabled={!clientForm.title.trim() || !clientForm.client_id || savingClient}
              className="font-mono text-[10px] uppercase tracking-widest px-4 py-2 bg-cyan-primary text-bg-base hover:bg-cyan-primary/80 transition-colors disabled:opacity-40"
            >
              {savingClient ? t("developer.tasks.saving") : t("developer.tasks.createTask")}
            </button>
            <button
              onClick={() => setShowClientForm(false)}
              className="font-mono text-[10px] uppercase tracking-widest px-4 py-2 border border-bg-border text-text-muted hover:text-text-primary transition-colors"
            >
              {t("developer.tasks.cancel")}
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-bg-border mb-6">
        <button
          onClick={() => setTab("personal")}
          className={`px-5 py-3 font-mono text-[10px] uppercase tracking-widest border-b-2 transition-colors ${
            tab === "personal" ? "border-violet-400 text-violet-400" : "border-transparent text-text-muted hover:text-text-primary"
          }`}
        >
          {t("developer.tasks.personalTabs")} ({myTasks.length})
        </button>
        <button
          onClick={() => setTab("client")}
          className={`px-5 py-3 font-mono text-[10px] uppercase tracking-widest border-b-2 transition-colors ${
            tab === "client" ? "border-cyan-primary text-cyan-primary" : "border-transparent text-text-muted hover:text-text-primary"
          }`}
        >
          {t("developer.tasks.clientTabs")} ({clientTasks.length})
        </button>
      </div>

      {/* Personal task filters */}
      {tab === "personal" && (
        <div className="flex gap-1 mb-4 flex-wrap">
          {(["all", "todo", "in_progress", "done"] as const).map(s => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border transition-colors ${
                filter === s
                  ? "bg-violet-400 text-bg-base border-violet-400"
                  : "border-bg-border text-text-muted hover:text-text-primary"
              }`}
            >
              {s === "all" ? `${t("developer.tasks.filters.all")} (${myTasks.length})`
                : s === "todo"        ? `${t("developer.tasks.filters.todo")} (${counts.todo})`
                : s === "in_progress" ? `${t("developer.tasks.filters.active")} (${counts.in_progress})`
                :                       `${t("developer.tasks.filters.done")} (${counts.done})`}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-24 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <div className="size-12 rounded-full bg-bg-card border border-bg-border flex items-center justify-center text-text-muted text-xl">✓</div>
          <p className="font-mono text-[10px] text-text-muted">
            {tab === "personal" ? t("developer.tasks.noPersonalTasks") : t("developer.tasks.noClientTasks")}
          </p>
        </div>
      ) : tab === "personal" && kanban ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 items-start">
          {KANBAN_COLS.map(col => {
            const colTasks = myTasks.filter(tk => tk.status === col.status);
            return (
              <div
                key={col.status}
                onDragOver={e => { e.preventDefault(); setDragOver(col.status); }}
                onDragLeave={() => setDragOver(null)}
                onDrop={() => {
                  if (dragId && dragId !== col.status) {
                    const task = myTasks.find(tk => tk.id === dragId);
                    if (task && task.status !== col.status) updateMyStatus(dragId, col.status);
                  }
                  setDragId(null);
                  setDragOver(null);
                }}
                className={`flex flex-col gap-2 min-h-32 p-2 border transition-colors ${
                  dragOver === col.status ? "border-opacity-60 bg-bg-card/60" : "border-bg-border/40"
                }`}
                style={dragOver === col.status ? { borderColor: col.color } : {}}
              >
                <div className="flex items-center gap-2 px-1 py-1 mb-1">
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: col.color }} />
                  <span className="font-mono text-[9px] uppercase tracking-widest" style={{ color: col.color }}>
                    {col.label}
                  </span>
                  <span className="font-mono text-[9px] text-text-muted ml-auto">{colTasks.length}</span>
                </div>
                {colTasks.map(t => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => { setDragId(null); setDragOver(null); }}
                    className={`cursor-grab active:cursor-grabbing transition-opacity ${dragId === t.id ? "opacity-40" : "opacity-100"}`}
                  >
                    <TaskCard task={t} onStatus={updateMyStatus} onDelete={deleteTask} updating={updating} />
                  </div>
                ))}
                {colTasks.length === 0 && (
                  <div className="flex-1 flex items-center justify-center py-6">
                    <span className="font-mono text-[9px] text-text-muted/40">{t("developer.tasks.dropHere")}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tab === "personal"
            ? (filtered as DevTask[]).map(t => (
                <TaskCard key={t.id} task={t} onStatus={updateMyStatus} onDelete={deleteTask} updating={updating} />
              ))
            : (filtered as ClientTask[]).map(t => (
                <ClientTaskCard key={t.id} task={t} onStatus={updateClientStatus} updating={updating} />
              ))
          }
        </div>
      )}
    </div>
  );
}
