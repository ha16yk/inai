"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";

interface Developer {
  id: string;
  full_name: string | null;
  email: string;
  assigned_count: number;
}

interface Client {
  id: string;
  full_name: string | null;
  email: string;
  company_name: string | null;
  assigned_developer_id: string | null;
}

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

interface Msg {
  id: string;
  sender_role: "admin" | "developer";
  content: string | null;
  media_url: string | null;
  media_type: "image" | "file" | "video" | null;
  read_at: string | null;
  created_at: string;
}

function MsgMediaPreview({ url, type }: { url: string; type: string }) {
  if (type === "image") {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1">
        <Image src={url} alt="attachment" width={160} height={120} className="rounded-sm object-cover max-h-28 w-auto" unoptimized />
      </a>
    );
  }
  if (type === "video") {
    return <video src={url} controls className="mt-1 max-w-[160px] rounded-sm" />;
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="mt-1 flex items-center gap-1.5 border border-current/20 px-2 py-1.5 hover:opacity-80">
      <svg width="12" height="12" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M2 2h7l3 3v7H2V2z" strokeLinejoin="round" />
        <path d="M9 2v3h3" strokeLinejoin="round" />
      </svg>
      <span className="font-mono text-[9px]">Download file</span>
    </a>
  );
}

interface KanbanTask {
  id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high";
  client_id: string | null;
  due_date: string | null;
  created_at: string;
  profiles: { full_name: string | null; email: string } | null;
  leads: { name: string; company: string | null } | null;
}

interface KMsg {
  id: string;
  sender_role: "admin" | "client" | "developer";
  content: string;
  created_at: string;
  profiles: { full_name: string | null } | null;
}

const KANBAN_COLS: { key: KanbanTask["status"]; label: string; color: string }[] = [
  { key: "todo",        label: "To Do",       color: "text-text-muted"   },
  { key: "in_progress", label: "In Progress",  color: "text-yellow-400"   },
  { key: "review",      label: "Review",       color: "text-orange-400"   },
  { key: "done",        label: "Done",         color: "text-green-400"    },
];

const P_STYLE: Record<string, string> = {
  high:   "text-red-400 border-red-500/30",
  medium: "text-yellow-400 border-yellow-400/30",
  low:    "text-text-muted border-bg-border",
};
const S_STYLE: Record<string, string> = {
  todo:        "text-text-muted border-bg-border",
  in_progress: "text-cyan-primary border-cyan-primary/30",
  done:        "text-green-400 border-green-500/30",
};

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── Panel tab for a selected developer ────────────────────────────────────────
function DevPanel({
  dev,
  clients,
  onAssign,
  saving,
}: {
  dev: Developer;
  clients: Client[];
  onAssign: (clientId: string, devId: string | null) => void;
  saving: string | null;
}) {
  const [tab,        setTab]       = useState<"tasks" | "chat" | "clients">("tasks");
  const [taskSubTab, setTaskSubTab]= useState<"personal" | "client">("personal");
  const [tasks,      setTasks]     = useState<DevTask[]>([]);
  const [msgs,       setMsgs]      = useState<Msg[]>([]);
  const [tLoading,   setTLoading]  = useState(true);
  const [mLoading,   setMLoading]  = useState(false);
  const [input,      setInput]     = useState("");
  const [sending,    setSending]   = useState(false);
  const [uploading,  setUploading] = useState(false);
  const [updating,   setUpdating]  = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showNew,    setShowNew]   = useState(false);
  const [savingT,    setSavingT]   = useState(false);
  const bottomRef  = useRef<HTMLDivElement>(null);
  const ctBottomRef= useRef<HTMLDivElement>(null);
  const [newTask, setNewTask] = useState({
    title: "", description: "", priority: "medium" as DevTask["priority"], due_date: "",
  });

  // Client tasks state (tasks assigned to this dev that belong to a client)
  const [ctTasks,    setCtTasks]   = useState<KanbanTask[]>([]);
  const [ctLoad,     setCtLoad]    = useState(false);
  const [activeCT,   setActiveCT]  = useState<KanbanTask | null>(null);
  const [ctMsgs,     setCtMsgs]    = useState<KMsg[]>([]);
  const [ctMsgLoad,  setCtMsgLoad] = useState(false);
  const [ctInput,    setCtInput]   = useState("");
  const [ctSending,  setCtSending] = useState(false);
  const [showNewCT,  setShowNewCT] = useState(false);
  const [savingCT,   setSavingCT]  = useState(false);
  const [ctError,    setCtError]   = useState<string | null>(null);
  const [newCT, setNewCT] = useState({
    title: "", description: "", priority: "medium" as KanbanTask["priority"],
    due_date: "", client_id: "",
  });

  // Fetch tasks on mount
  useEffect(() => {
    setTLoading(true);
    fetch(`/api/admin/developer-tasks/${dev.id}`)
      .then(r => r.json()).then(d => { setTasks(Array.isArray(d) ? d : []); setTLoading(false); })
      .catch(() => setTLoading(false));
  }, [dev.id]);

  // Fetch chat + poll every 3 s when chat tab is active
  const syncChat = useCallback(() => {
    fetch(`/api/admin/dev-chat/${dev.id}`)
      .then(r => r.json())
      .then(d => {
        if (!Array.isArray(d)) return;
        setMsgs(prev => {
          const pending = prev.filter(m => m.id.startsWith("opt-"));
          setMLoading(false);
          return [...d, ...pending];
        });
      })
      .catch(() => setMLoading(false));
  }, [dev.id]);

  useEffect(() => {
    if (tab !== "chat") return;
    setMLoading(true);
    syncChat();
    const id = setInterval(syncChat, 3000);
    return () => clearInterval(id);
  }, [tab, syncChat]);

  // Realtime chat messages
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase.channel(`admin-dev-chat:${dev.id}`)
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "dev_messages",
        filter: `developer_id=eq.${dev.id}` },
        () => {
          syncChat();
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [dev.id]);

  // Realtime task updates
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase.channel(`admin-dev-tasks:${dev.id}`)
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "developer_tasks",
        filter: `developer_id=eq.${dev.id}` },
        (payload: { new: DevTask }) => setTasks(prev => [payload.new, ...prev]),
      )
      .on("postgres_changes" as const, { event: "UPDATE", schema: "public", table: "developer_tasks",
        filter: `developer_id=eq.${dev.id}` },
        (payload: { new: DevTask }) => setTasks(prev => prev.map(t => t.id === payload.new.id ? payload.new : t)),
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [dev.id]);

  useEffect(() => {
    if (tab === "chat") setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, [tab, msgs]);

  // Fetch client tasks when switching to the client sub-tab
  useEffect(() => {
    if (tab !== "tasks" || taskSubTab !== "client") return;
    setCtLoad(true);
    setActiveCT(null);
    fetch(`/api/admin/client-tasks?developer_id=${dev.id}`)
      .then(r => r.json())
      .then(d => { setCtTasks(Array.isArray(d) ? d : []); setCtLoad(false); })
      .catch(() => setCtLoad(false));
  }, [tab, taskSubTab, dev.id]);

  useEffect(() => {
    if (activeCT) setTimeout(() => ctBottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, [ctMsgs, activeCT]);

  async function openCTTask(task: KanbanTask) {
    setActiveCT(task);
    setCtMsgs([]);
    setCtMsgLoad(true);
    const r = await fetch(`/api/admin/client-tasks/${task.id}/messages`);
    const d = await r.json() as KMsg[];
    setCtMsgs(Array.isArray(d) ? d : []);
    setCtMsgLoad(false);
  }

  // Poll active client task messages every 3 s
  useEffect(() => {
    if (!activeCT) return;
    const poll = () => {
      fetch(`/api/admin/client-tasks/${activeCT.id}/messages`)
        .then(r => r.json())
        .then((d: KMsg[]) => { if (Array.isArray(d)) setCtMsgs(d); })
        .catch(() => {});
    };
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [activeCT]);

  async function sendCTMsg() {
    if (!ctInput.trim() || !activeCT || ctSending) return;
    setCtSending(true);
    const r = await fetch(`/api/admin/client-tasks/${activeCT.id}/messages`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: ctInput.trim() }),
    });
    if (r.ok) { const m = await r.json() as KMsg; setCtMsgs(p => [...p, m]); setCtInput(""); }
    setCtSending(false);
  }

  async function createClientTask() {
    if (!newCT.title.trim() || !newCT.client_id || savingCT) return;
    setSavingCT(true);
    setCtError(null);
    const r = await fetch("/api/admin/client-tasks", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newCT.title.trim(),
        description: newCT.description || null,
        priority: newCT.priority,
        due_date: newCT.due_date || null,
        client_id: newCT.client_id,
        developer_id: dev.id,
      }),
    });
    if (r.ok) {
      const t = await r.json() as KanbanTask;
      setCtTasks(p => [t, ...p]);
      setNewCT({ title: "", description: "", priority: "medium", due_date: "", client_id: "" });
      setShowNewCT(false);
    } else {
      const e = await r.json().catch(() => ({})) as { error?: string };
      setCtError(e.error ?? `Error ${r.status}`);
    }
    setSavingCT(false);
  }

  async function sendMsg() {
    if (!input.trim() || sending) return;
    setSending(true);
    const r = await fetch(`/api/admin/dev-chat/${dev.id}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: input.trim() }),
    });
    if (r.ok) { const m = await r.json() as Msg; setMsgs(p => [...p, m]); setInput(""); }
    setSending(false);
  }

  async function uploadMedia(file: File) {
    setUploading(true);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/chat/upload", { method: "POST", body: form });
    if (!res.ok) { setUploading(false); return; }
    // `url` is a short-lived preview for the optimistic bubble; `path` is what
    // gets persisted. Posting the URL is what made attachments expire.
    const { url, path, media_type } = await res.json() as { url: string; path: string; media_type: string };
    const r = await fetch(`/api/admin/dev-chat/${dev.id}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_path: path, media_type }),
    });
    if (r.ok) { const m = await r.json() as Msg; setMsgs(p => [...p, m]); }
    setUploading(false);
  }

  async function createTask() {
    if (!newTask.title.trim() || savingT) return;
    setSavingT(true);
    const r = await fetch(`/api/admin/developer-tasks/${dev.id}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newTask, title: newTask.title.trim() }),
    });
    if (r.ok) {
      const t = await r.json() as DevTask;
      setTasks(p => [t, ...p]);
      setNewTask({ title: "", description: "", priority: "medium", due_date: "" });
      setShowNew(false);
    }
    setSavingT(false);
  }

  async function updateStatus(id: string, status: DevTask["status"]) {
    setUpdating(id);
    await fetch(`/api/admin/developer-tasks/${dev.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    setTasks(p => p.map(t => t.id === id ? { ...t, status } : t));
    setUpdating(null);
  }

  const assignedClients = clients.filter(c => c.assigned_developer_id === dev.id);
  const unassignedClients = clients.filter(c => !c.assigned_developer_id);
  const activeTasks = tasks.filter(t => t.status === "in_progress").length;
  const doneTasks   = tasks.filter(t => t.status === "done").length;

  return (
    <div className="flex flex-col h-full">
      {/* Dev header */}
      <div className="px-5 py-4 border-b border-bg-border shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <div className="size-10 rounded-full bg-violet-400/10 border border-violet-400/30 flex items-center justify-center font-mono text-base text-violet-400 font-bold shrink-0">
            {(dev.full_name ?? dev.email)[0].toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-body text-sm font-semibold text-text-primary truncate">{dev.full_name ?? dev.email}</div>
            <div className="font-mono text-[9px] text-text-muted truncate">{dev.email}</div>
          </div>
        </div>
        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Clients",  value: assignedClients.length, color: "text-cyan-primary"  },
            { label: "Active",   value: activeTasks,            color: "text-violet-400"    },
            { label: "Done",     value: doneTasks,              color: "text-green-400"     },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-bg-base border border-bg-border p-2 text-center">
              <div className={`font-display text-lg font-black ${color}`}>{value}</div>
              <div className="font-mono text-[8px] text-text-muted uppercase tracking-widest">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-bg-border shrink-0">
        {(["tasks", "chat", "clients"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-3 min-h-[44px] font-mono text-[9px] uppercase tracking-widest border-b-2 transition-colors ${
              tab === t ? "border-cyan-primary text-cyan-primary" : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tasks tab */}
      {tab === "tasks" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-tab switcher */}
          <div className="flex border-b border-bg-border shrink-0">
            {(["personal", "client"] as const).map(st => (
              <button key={st} onClick={() => setTaskSubTab(st)}
                className={`flex-1 py-2.5 min-h-[40px] font-mono text-[9px] uppercase tracking-widest transition-colors border-b-2 ${
                  taskSubTab === st ? "border-violet-400 text-violet-400" : "border-transparent text-text-muted hover:text-text-primary"
                }`}
              >
                {st === "personal" ? "Personal" : "Client Tasks"}
              </button>
            ))}
          </div>

          {/* ── Personal sub-tab ── */}
          {taskSubTab === "personal" && (
          <div className="flex-1 overflow-y-auto flex flex-col">
          <div className="px-4 py-3 border-b border-bg-border shrink-0 flex items-center justify-between">
            <span className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{tasks.length} tasks</span>
            <button onClick={() => setShowNew(v => !v)}
              className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10 transition-colors"
            >
              + Assign Task
            </button>
          </div>

          {showNew && (
            <div className="mx-4 my-3 p-4 border border-cyan-primary/20 bg-bg-surface flex flex-col gap-2 shrink-0">
              <div className="font-mono text-[8px] text-cyan-primary uppercase tracking-widest">New Task for {dev.full_name ?? "Developer"}</div>
              <input
                value={newTask.title}
                onChange={e => setNewTask(p => ({ ...p, title: e.target.value }))}
                placeholder="Task title…"
                className="bg-bg-card border border-bg-border px-3 py-2 font-body text-xs text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
              />
              <textarea
                value={newTask.description}
                onChange={e => setNewTask(p => ({ ...p, description: e.target.value }))}
                placeholder="Description (optional)"
                rows={2}
                className="bg-bg-card border border-bg-border px-3 py-2 font-body text-xs text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted resize-none"
              />
              <div className="flex gap-2">
                <select value={newTask.priority} onChange={e => setNewTask(p => ({ ...p, priority: e.target.value as DevTask["priority"] }))}
                  className="flex-1 bg-bg-card border border-bg-border px-2 py-1.5 font-mono text-[9px] text-text-primary focus:outline-none"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
                <input type="date" value={newTask.due_date}
                  onChange={e => setNewTask(p => ({ ...p, due_date: e.target.value }))}
                  className="flex-1 bg-bg-card border border-bg-border px-2 py-1.5 font-mono text-[9px] text-text-primary focus:outline-none"
                />
              </div>
              <div className="flex gap-2">
                <button onClick={() => void createTask()} disabled={!newTask.title.trim() || savingT}
                  className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 bg-cyan-primary text-bg-base disabled:opacity-40"
                >
                  {savingT ? "…" : "Assign"}
                </button>
                <button onClick={() => setShowNew(false)}
                  className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border border-bg-border text-text-muted hover:text-text-primary"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {tLoading ? (
            <div className="font-mono text-[10px] text-text-muted animate-pulse text-center py-8">Loading…</div>
          ) : tasks.length === 0 ? (
            <div className="font-mono text-[10px] text-text-muted text-center py-8 opacity-60">No tasks yet.</div>
          ) : (
            <div className="flex flex-col divide-y divide-bg-border/50 px-4 py-2">
              {tasks.map(t => {
                const NEXT: Record<DevTask["status"], DevTask["status"] | null> = { todo: "in_progress", in_progress: "review", review: "done", done: null };
                const NEXT_LABEL: Record<DevTask["status"], string>            = { todo: "Start",         in_progress: "Send for Review", review: "Mark Done", done: "" };
                const next = NEXT[t.status];
                return (
                  <div key={t.id} className="py-3 flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`font-mono text-[8px] border px-1 py-0.5 ${S_STYLE[t.status]}`}>{t.status.replace("_"," ")}</span>
                      <span className={`font-mono text-[8px] border px-1 py-0.5 ${P_STYLE[t.priority]}`}>{t.priority}</span>
                      {t.due_date && (
                        <span className="font-mono text-[8px] text-text-muted border border-bg-border px-1 py-0.5">
                          {new Date(t.due_date).toLocaleDateString("en-US",{month:"short",day:"numeric"})}
                        </span>
                      )}
                      <span className="font-mono text-[8px] text-text-muted ml-auto">{timeAgo(t.created_at)}</span>
                    </div>
                    <p className="font-body text-xs text-text-primary leading-snug">{t.title}</p>
                    {t.description && <p className="font-body text-[10px] text-text-muted line-clamp-1">{t.description}</p>}
                    {next && (
                      <button disabled={updating === t.id} onClick={() => void updateStatus(t.id, next)}
                        className={`self-start font-mono text-[8px] uppercase tracking-widest px-2.5 py-1 border transition-colors disabled:opacity-40 mt-0.5 ${
                          next === "done" ? "border-green-500/40 text-green-400 hover:bg-green-500/10"
                            : "border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10"
                        }`}
                      >
                        {updating === t.id ? "…" : NEXT_LABEL[t.status]}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
          )}

          {/* ── Client Tasks sub-tab ── */}
          {taskSubTab === "client" && (
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
              {/* Left: task list + create form */}
              <div className="flex-1 overflow-y-auto flex flex-col">
                <div className="px-4 py-3 border-b border-bg-border shrink-0 flex items-center justify-between">
                  <span className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{ctTasks.length} client tasks</span>
                  <button onClick={() => setShowNewCT(v => !v)}
                    className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border border-violet-400/40 text-violet-400 hover:bg-violet-400/10 transition-colors">
                    + New Client Task
                  </button>
                </div>

                {showNewCT && (
                  <div className="mx-4 my-3 p-4 border border-violet-400/20 bg-bg-surface flex flex-col gap-2 shrink-0">
                    <div className="font-mono text-[8px] text-violet-400 uppercase tracking-widest">Assign client task to {dev.full_name ?? "Developer"}</div>
                    <select value={newCT.client_id} onChange={e => setNewCT(p => ({ ...p, client_id: e.target.value }))}
                      className="bg-bg-card border border-bg-border px-2 py-1.5 font-mono text-[9px] text-text-primary focus:outline-none focus:border-violet-400/60">
                      <option value="">— Select client —</option>
                      {clients.map(c => (
                        <option key={c.id} value={c.id}>{c.full_name ?? c.email}{c.company_name ? ` · ${c.company_name}` : ""}</option>
                      ))}
                    </select>
                    <input value={newCT.title} onChange={e => setNewCT(p => ({ ...p, title: e.target.value }))}
                      placeholder="Task title…"
                      className="bg-bg-card border border-bg-border px-3 py-2 font-body text-xs text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted"
                    />
                    <textarea value={newCT.description} onChange={e => setNewCT(p => ({ ...p, description: e.target.value }))}
                      placeholder="Description (optional)" rows={2}
                      className="bg-bg-card border border-bg-border px-3 py-2 font-body text-xs text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted resize-none"
                    />
                    <div className="flex gap-2">
                      <select value={newCT.priority} onChange={e => setNewCT(p => ({ ...p, priority: e.target.value as KanbanTask["priority"] }))}
                        className="flex-1 bg-bg-card border border-bg-border px-2 py-1.5 font-mono text-[9px] text-text-primary focus:outline-none">
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                      <input type="date" value={newCT.due_date} onChange={e => setNewCT(p => ({ ...p, due_date: e.target.value }))}
                        className="flex-1 bg-bg-card border border-bg-border px-2 py-1.5 font-mono text-[9px] text-text-primary focus:outline-none" />
                    </div>
                    {ctError && (
                      <p className="font-mono text-[9px] text-red-400">{ctError}</p>
                    )}
                    <div className="flex gap-2">
                      <button onClick={() => void createClientTask()} disabled={!newCT.title.trim() || !newCT.client_id || savingCT}
                        className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 bg-violet-400 text-bg-base disabled:opacity-40">
                        {savingCT ? "…" : "Create"}
                      </button>
                      <button onClick={() => { setShowNewCT(false); setCtError(null); }}
                        className="font-mono text-[9px] uppercase tracking-widest px-3 py-1.5 border border-bg-border text-text-muted hover:text-text-primary">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {ctLoad ? (
                  <div className="font-mono text-[10px] text-text-muted animate-pulse text-center py-8">Loading…</div>
                ) : ctTasks.length === 0 ? (
                  <div className="font-mono text-[10px] text-text-muted text-center py-8 opacity-60">No client tasks yet.</div>
                ) : (
                  <div className="flex flex-col divide-y divide-bg-border/50 px-4 py-2">
                    {ctTasks.map(t => {
                      const clientName = t.profiles?.full_name ?? t.profiles?.email ?? t.leads?.name ?? "—";
                      const S: Record<string, string> = {
                        todo: "text-text-muted border-bg-border",
                        in_progress: "text-yellow-400 border-yellow-400/30",
                        review: "text-orange-400 border-orange-400/30",
                        done: "text-green-400 border-green-500/30",
                      };
                      return (
                        <div key={t.id} onClick={() => void openCTTask(t)}
                          className={`py-3 flex flex-col gap-1 cursor-pointer hover:bg-bg-card/50 -mx-1 px-1 transition-colors ${activeCT?.id === t.id ? "bg-bg-card/70" : ""}`}>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`font-mono text-[8px] border px-1 py-0.5 ${S[t.status]}`}>{t.status.replace("_"," ")}</span>
                            <span className={`font-mono text-[8px] border px-1 py-0.5 ${P_STYLE[t.priority]}`}>{t.priority}</span>
                            <span className="font-mono text-[8px] text-cyan-primary/70 border border-cyan-primary/20 px-1 py-0.5">{clientName}</span>
                          </div>
                          <p className="font-body text-xs text-text-primary leading-snug">{t.title}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: message thread for selected client task */}
              {activeCT && (
                <div className="w-full md:w-60 md:shrink-0 border-t md:border-t-0 md:border-l border-bg-border flex flex-col overflow-hidden max-h-[70vh] md:max-h-none">
                  <div className="px-3 py-2.5 border-b border-bg-border shrink-0">
                    <p className="font-body text-xs text-text-primary font-medium line-clamp-1">{activeCT.title}</p>
                    <p className="font-mono text-[8px] text-cyan-primary/70 mt-0.5">
                      {activeCT.profiles?.full_name ?? activeCT.profiles?.email ?? activeCT.leads?.name ?? "Client"}
                    </p>
                  </div>
                  <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-1.5">
                    {ctMsgLoad ? (
                      <div className="font-mono text-[9px] text-text-muted animate-pulse text-center py-4">Loading…</div>
                    ) : ctMsgs.length === 0 ? (
                      <div className="font-mono text-[9px] text-text-muted text-center py-4 opacity-60">No messages yet.</div>
                    ) : ctMsgs.map(m => (
                      <div key={m.id} className={`flex flex-col ${m.sender_role === "admin" ? "items-end" : "items-start"}`}>
                        <div className="font-mono text-[7px] text-text-muted px-1 mb-0.5">
                          {m.sender_role === "admin" ? "You" : m.profiles?.full_name ?? m.sender_role}
                        </div>
                        <div className={`max-w-[90%] px-2 py-1.5 font-body text-[11px] leading-relaxed ${
                          m.sender_role === "admin" ? "bg-cyan-primary/20 border border-cyan-primary/30 text-text-primary"
                          : m.sender_role === "developer" ? "bg-violet-400/10 border border-violet-400/20 text-text-primary"
                          : "bg-bg-card border border-bg-border text-text-primary"
                        }`}>{m.content}</div>
                      </div>
                    ))}
                    <div ref={ctBottomRef} />
                  </div>
                  <div className="px-3 py-2 border-t border-bg-border shrink-0 flex gap-1.5">
                    <input value={ctInput} onChange={e => setCtInput(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && !e.shiftKey && void sendCTMsg()}
                      placeholder="Message…"
                      className="flex-1 bg-bg-card border border-bg-border px-2 py-1.5 font-body text-[11px] text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted min-w-0"
                    />
                    <button onClick={() => void sendCTMsg()} disabled={ctSending || !ctInput.trim()}
                      className="shrink-0 px-2.5 py-1.5 bg-cyan-primary text-bg-base font-mono text-[8px] uppercase disabled:opacity-40 hover:bg-cyan-primary/80 transition-colors">
                      →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Chat tab */}
      {tab === "chat" && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2">
            {mLoading && <div className="font-mono text-[10px] text-text-muted animate-pulse text-center pt-8">Loading…</div>}
            {!mLoading && msgs.length === 0 && (
              <div className="font-mono text-[10px] text-text-muted text-center pt-8 opacity-60">No messages yet.</div>
            )}
            {msgs.map(m => (
              <div key={m.id} className={`flex flex-col gap-0.5 ${m.sender_role === "admin" ? "items-end" : "items-start"}`}>
                <div className="font-mono text-[8px] text-text-muted px-1">
                  {m.sender_role === "admin" ? "You" : dev.full_name ?? "Dev"} · {timeAgo(m.created_at)}
                </div>
                <div className={`max-w-[85%] px-3 py-2 font-body text-xs leading-relaxed ${
                  m.sender_role === "admin"
                    ? "bg-cyan-primary/20 border border-cyan-primary/30 text-text-primary"
                    : "bg-bg-card border border-bg-border text-text-primary"
                }`}>
                  {m.content && <span>{m.content}</span>}
                  {m.media_url && m.media_type && <MsgMediaPreview url={m.media_url} type={m.media_type} />}
                </div>
                {m.sender_role === "admin" && m.read_at && (
                  <span className="font-mono text-[7px] text-text-muted px-1">✓ seen</span>
                )}
              </div>
            ))}
            {uploading && (
              <div className="flex justify-end">
                <div className="px-3 py-1.5 font-mono text-[9px] text-cyan-primary bg-cyan-primary/10 border border-cyan-primary/30 animate-pulse">
                  Uploading…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
          <div className="px-4 py-3 border-t border-bg-border shrink-0">
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept="image/*,video/mp4,.pdf,.doc,.docx,.txt"
              onChange={e => { const f = e.target.files?.[0]; if (f) void uploadMedia(f); e.target.value = ""; }}
            />
            <div className="flex gap-2">
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="p-2 text-text-muted hover:text-text-primary transition-colors disabled:opacity-40 shrink-0"
                title="Attach file"
              >
                <svg width="14" height="14" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M15 8.5L8 15.5a4.5 4.5 0 01-6.36-6.36L8.5 2.3a3 3 0 014.24 4.24L6.22 13.06a1.5 1.5 0 01-2.12-2.12L10 5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && !e.shiftKey && void sendMsg()}
                placeholder={`Message ${dev.full_name ?? "developer"}…`}
                className="flex-1 bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
              />
              <button onClick={() => void sendMsg()} disabled={sending || !input.trim()}
                className="px-3 py-2 min-h-[44px] min-w-[44px] bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors disabled:opacity-40 shrink-0"
              >
                {sending ? "…" : "→"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clients tab */}
      {tab === "clients" && (
        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-4">
          {/* Assigned clients */}
          <div>
            <div className="font-mono text-[8px] text-text-muted uppercase tracking-widest mb-2">Assigned ({assignedClients.length})</div>
            {assignedClients.length === 0 ? (
              <p className="font-mono text-[9px] text-text-muted opacity-60">None assigned yet.</p>
            ) : (
              <div className="flex flex-col gap-1">
                {assignedClients.map(c => (
                  <div key={c.id} className="flex items-center gap-2 p-2 bg-bg-card border border-bg-border">
                    <div className="size-6 rounded-full bg-cyan-primary/10 border border-cyan-primary/20 flex items-center justify-center font-mono text-[9px] text-cyan-primary font-bold shrink-0">
                      {(c.full_name ?? c.email)[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-body text-xs text-text-primary truncate">{c.full_name ?? c.email}</div>
                      {c.company_name && <div className="font-mono text-[8px] text-text-muted truncate">{c.company_name}</div>}
                    </div>
                    <button
                      disabled={saving === c.id}
                      onClick={() => onAssign(c.id, null)}
                      className="font-mono text-[8px] text-text-muted hover:text-red-400 transition-colors shrink-0 disabled:opacity-40"
                    >
                      {saving === c.id ? "…" : "Unassign"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assign new client */}
          {unassignedClients.length > 0 && (
            <div>
              <div className="font-mono text-[8px] text-text-muted uppercase tracking-widest mb-2">Assign Client</div>
              <div className="flex flex-col gap-1">
                {unassignedClients.map(c => (
                  <div key={c.id} className="flex items-center gap-2 p-2 border border-dashed border-bg-border hover:border-cyan-primary/30 transition-colors">
                    <div className="size-6 rounded-full bg-bg-border flex items-center justify-center font-mono text-[9px] text-text-muted font-bold shrink-0">
                      {(c.full_name ?? c.email)[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-body text-xs text-text-secondary truncate">{c.full_name ?? c.email}</div>
                    </div>
                    <button
                      disabled={saving === c.id}
                      onClick={() => onAssign(c.id, dev.id)}
                      className="font-mono text-[8px] text-cyan-primary hover:underline transition-colors shrink-0 disabled:opacity-40"
                    >
                      {saving === c.id ? "…" : "Assign →"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
export default function AdminDevelopersPage() {
  const [developers, setDevelopers] = useState<Developer[]>([]);
  const [clients,    setClients]    = useState<Client[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [selected,   setSelected]   = useState<Developer | null>(null);
  const [saving,     setSaving]     = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/developers").then(r => r.json()),
      fetch("/api/admin/clients-list").then(r => r.json()),
    ]).then(([devs, cls]) => {
      const devArr = Array.isArray(devs) ? devs : [];
      setDevelopers(devArr);
      setClients(Array.isArray(cls) ? cls : []);
      if (devArr.length > 0 && !selected) setSelected(devArr[0]);
      setLoading(false);
    }).catch(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function assignDeveloper(clientId: string, developerId: string | null) {
    setSaving(clientId);
    const res = await fetch("/api/admin/assign-developer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, developer_id: developerId }),
    });
    if (res.ok) {
      const wasAssigned = clients.find(c => c.id === clientId)?.assigned_developer_id ?? null;
      setClients(prev =>
        prev.map(c => c.id === clientId ? { ...c, assigned_developer_id: developerId } : c),
      );
      setDevelopers(prev => prev.map(d => {
        if (developerId && d.id === developerId) return { ...d, assigned_count: d.assigned_count + 1 };
        if (wasAssigned && d.id === wasAssigned) return { ...d, assigned_count: Math.max(0, d.assigned_count - 1) };
        return d;
      }));
    }
    setSaving(null);
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <span className="font-mono text-xs text-text-muted animate-pulse">Loading developers…</span>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Left: developer list */}
      <div className={`w-full lg:w-64 lg:shrink-0 border-r border-bg-border flex flex-col bg-bg-surface ${selected ? "hidden lg:flex" : "flex"}`}>
        <div className="px-5 py-4 border-b border-bg-border shrink-0">
          <h1 className="font-display text-lg font-black text-text-primary tracking-tight">Developers</h1>
          <p className="font-mono text-[9px] text-text-muted mt-0.5">{developers.length} team members</p>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {developers.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="font-mono text-[10px] text-text-muted">No developers yet.</p>
              <p className="font-mono text-[9px] text-text-muted opacity-60 mt-2">
                Set a user&apos;s role to &quot;developer&quot; in Supabase Studio.
              </p>
            </div>
          ) : (
            developers.map(dev => {
              const isSelected = selected?.id === dev.id;
              return (
                <button
                  key={dev.id}
                  onClick={() => setSelected(dev)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
                    isSelected ? "bg-cyan-primary/10 border-r-2 border-cyan-primary" : "hover:bg-bg-card"
                  }`}
                >
                  <div className={`size-9 rounded-full flex items-center justify-center font-mono text-sm font-bold shrink-0 ${
                    isSelected ? "bg-cyan-primary/20 border border-cyan-primary/40 text-cyan-primary"
                               : "bg-violet-400/10 border border-violet-400/20 text-violet-400"
                  }`}>
                    {(dev.full_name ?? dev.email)[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-body text-sm text-text-primary truncate font-medium">
                      {dev.full_name ?? dev.email}
                    </div>
                    <div className="font-mono text-[9px] text-text-muted">
                      {dev.assigned_count} client{dev.assigned_count !== 1 ? "s" : ""}
                    </div>
                  </div>
                  {isSelected && <span className="text-cyan-primary text-xs shrink-0">›</span>}
                </button>
              );
            })
          )}
        </div>

        <div className="border-t border-bg-border px-5 py-3 shrink-0">
          <p className="font-mono text-[8px] text-text-muted opacity-60 leading-relaxed">
            To add a developer, set their role to &quot;developer&quot; in Supabase Studio → profiles table.
          </p>
        </div>
      </div>

      {/* Right: selected developer panel */}
      <div className={`flex-1 overflow-hidden ${selected ? "flex flex-col" : "hidden lg:flex lg:flex-col"}`}>
        {selected ? (
          <>
            <button
              onClick={() => setSelected(null)}
              className="lg:hidden shrink-0 flex items-center gap-2 px-4 py-3 min-h-[44px] border-b border-bg-border font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors"
            >
              ← Back to developers
            </button>
            <div className="flex-1 overflow-hidden">
              <DevPanel
                key={selected.id}
                dev={selected}
                clients={clients}
                onAssign={assignDeveloper}
                saving={saving}
              />
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="size-12 rounded-full bg-bg-card border border-bg-border flex items-center justify-center text-xl mx-auto mb-3">◈</div>
              <p className="font-mono text-[10px] text-text-muted">Select a developer to manage them</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
