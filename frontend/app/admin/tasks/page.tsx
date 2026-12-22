"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

interface ClientProfile {
  id: string;
  email: string;
  full_name: string | null;
}


interface Developer {
  id: string;
  email: string;
  full_name: string | null;
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high";
  client_id: string | null;
  lead_id: string | null;
  developer_id: string | null;
  due_date: string | null;
  created_at: string;
  profiles: { email: string; full_name: string | null } | null;
  leads: { name: string; company: string | null } | null;
  developer: { id: string; email: string; full_name: string | null } | null;
}

interface Message {
  id: string;
  sender_role: "admin" | "client" | "developer";
  content: string;
  created_at: string;
  profiles: { email: string; full_name: string | null } | null;
}

const STATUS_STYLE = {
  todo:        { color: "#6b7280", bg: "bg-gray-500/10",    text: "text-gray-400",   border: "border-gray-500/30" },
  in_progress: { color: "#facc15", bg: "bg-yellow-500/10",  text: "text-yellow-400", border: "border-yellow-500/30" },
  review:      { color: "#f97316", bg: "bg-orange-500/10",  text: "text-orange-400", border: "border-orange-500/30" },
  done:        { color: "#00d4d0", bg: "bg-cyan-500/10",    text: "text-cyan-primary",border: "border-cyan-500/30" },
};

const PRIORITY_STYLE = {
  low:    { color: "text-text-muted",   dot: "bg-gray-500"  },
  medium: { color: "text-yellow-400",   dot: "bg-yellow-400"},
  high:   { color: "text-red-400",      dot: "bg-red-400"   },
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

export default function AdminTasksPage() {
  const t = useT();

  const STATUS_META = {
    todo:        { ...STATUS_STYLE.todo,        label: t("admin.tasks.status.todo") },
    in_progress: { ...STATUS_STYLE.in_progress, label: t("admin.tasks.status.in_progress") },
    review:      { ...STATUS_STYLE.review,      label: t("admin.tasks.status.review") },
    done:        { ...STATUS_STYLE.done,        label: t("admin.tasks.status.done") },
  };

  const PRIORITY_META = {
    low:    { ...PRIORITY_STYLE.low,    label: t("admin.tasks.priority.low") },
    medium: { ...PRIORITY_STYLE.medium, label: t("admin.tasks.priority.medium") },
    high:   { ...PRIORITY_STYLE.high,   label: t("admin.tasks.priority.high") },
  };

  const [tasks, setTasks]         = useState<Task[]>([]);
  const [clients, setClients]     = useState<ClientProfile[]>([]);
  const [developers, setDevelopers] = useState<Developer[]>([]);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter]       = useState<"all" | Task["status"]>("all");

  // New task form
  const [showForm, setShowForm]   = useState(false);
  const [fTitle, setFTitle]       = useState("");
  const [fDesc, setFDesc]         = useState("");
  const [fClient, setFClient]     = useState("");
  const [fDeveloper, setFDeveloper] = useState("");
  const [fPriority, setFPriority] = useState<Task["priority"]>("medium");
  const [fDue, setFDue]           = useState("");
  const [saving, setSaving]       = useState(false);
  const [fTitleErr, setFTitleErr] = useState(false);

  // Chat panel
  const [activeTask, setActiveTask]   = useState<Task | null>(null);
  const [messages, setMessages]       = useState<Message[]>([]);
  const [msgInput, setMsgInput]       = useState("");
  const [sendingMsg, setSendingMsg]   = useState(false);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/client-tasks"),
      fetch("/api/admin/clients"),
      fetch("/api/admin/developers"),
    ]).then(async ([tr, cr, dr]) => {
      if (!tr.ok || !cr.ok || !dr.ok) throw new Error("load failed");
      const [t, c, d] = await Promise.all([tr.json(), cr.json(), dr.json()]);
      setTasks(Array.isArray(t) ? t : []);
      setClients(Array.isArray(c) ? c : []);
      setDevelopers(Array.isArray(d) ? d : []);
    }).catch(() => setLoadError(true)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Realtime: subscribe to new messages when a task chat is open
  useEffect(() => {
    if (!activeTask) return;
    const supabase = createClient();
    const ch = supabase.channel(`admin-task-chat:${activeTask.id}`)
      .on("postgres_changes" as const, {
        event: "INSERT", schema: "public", table: "task_messages",
        filter: `task_id=eq.${activeTask.id}`,
      }, (payload: unknown) => {
        const m = (payload as { new: Message }).new;
        setMessages(prev => prev.some(x => x.id === m.id) ? prev : [...prev, { ...m, profiles: null }]);
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [activeTask?.id]);

  async function openChat(task: Task) {
    setActiveTask(task);
    setMessages([]);
    setMsgsLoading(true);
    const r = await fetch(`/api/admin/client-tasks/${task.id}/messages`);
    const data = await r.json() as Message[];
    setMessages(Array.isArray(data) ? data : []);
    setMsgsLoading(false);
  }

  async function sendMessage() {
    if (!msgInput.trim() || !activeTask || sendingMsg) return;
    setSendingMsg(true);
    const r = await fetch(`/api/admin/client-tasks/${activeTask.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: msgInput.trim() }),
    });
    if (r.ok) {
      const msg = await r.json() as Message;
      setMessages(prev => [...prev, msg]);
      setMsgInput("");
    }
    setSendingMsg(false);
  }

  async function createTask() {
    if (!fTitle.trim()) { setFTitleErr(true); return; }
    setFTitleErr(false);
    setSaving(true);
    const r = await fetch("/api/admin/client-tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: fTitle,
        description: fDesc || null,
        client_id: fClient || null,
        developer_id: fDeveloper || null,
        priority: fPriority,
        due_date: fDue || null,
      }),
    });
    if (r.ok) {
      const task = await r.json() as Task;
      setTasks(prev => [task, ...prev]);
      setShowForm(false);
      setFTitle(""); setFDesc(""); setFClient(""); setFDeveloper(""); setFPriority("medium"); setFDue("");
    }
    setSaving(false);
  }

  async function updateStatus(id: string, status: Task["status"]) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t));
    if (activeTask?.id === id) setActiveTask(prev => prev ? { ...prev, status } : prev);
    await fetch(`/api/admin/client-tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  async function assignDeveloper(taskId: string, developerId: string | null) {
    const dev = developers.find(d => d.id === developerId) ?? null;
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, developer_id: developerId, developer: dev } : t));
    if (activeTask?.id === taskId) setActiveTask(prev => prev ? { ...prev, developer_id: developerId, developer: dev } : prev);
    await fetch(`/api/admin/client-tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ developer_id: developerId }),
    });
  }

  async function deleteTask(id: string) {
    setTasks(prev => prev.filter(t => t.id !== id));
    if (activeTask?.id === id) setActiveTask(null);
    await fetch(`/api/admin/client-tasks/${id}`, { method: "DELETE" });
  }

  const filtered = filter === "all" ? tasks : tasks.filter(t => t.status === filter);
  const statusCounts = Object.fromEntries(
    (["todo","in_progress","review","done"] as const).map(s => [s, tasks.filter(t => t.status === s).length])
  );

  return (
    <div className="flex flex-col lg:flex-row h-auto lg:h-screen lg:overflow-hidden">
      {/* Left panel — task list */}
      <div className="flex flex-col flex-1 min-w-0 lg:overflow-hidden">
        {/* Header */}
        {loadError && (
          <p className="px-4 md:px-6 pt-4 font-mono text-xs text-red-400">Could not load tasks.</p>
        )}
        <div className="px-4 md:px-6 pt-6 pb-4 border-b border-bg-border flex items-center justify-between gap-4 shrink-0">
          <div>
            <BracketLabel>{t("admin.tasks.badge")}</BracketLabel>
            <h1 className="font-display text-2xl font-black text-text-primary tracking-tight mt-1">{t("admin.tasks.heading")}</h1>
          </div>
          <Button size="sm" onClick={() => setShowForm(v => !v)}>
            {showForm ? t("admin.tasks.cancelForm") : t("admin.tasks.newTask")}
          </Button>
        </div>

        {/* New task form */}
        {showForm && (
          <div className="border-b border-bg-border bg-cyan-primary/5 px-4 md:px-6 py-4 flex flex-col gap-3 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("admin.tasks.form.titleLabel")}</label>
                <input
                  autoFocus value={fTitle} onChange={e => { setFTitle(e.target.value); if (e.target.value.trim()) setFTitleErr(false); }}
                  onKeyDown={e => e.key === "Enter" && void createTask()}
                  placeholder={t("admin.tasks.form.titlePlaceholder")}
                  className={`bg-bg-card border rounded-sm px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 ${fTitleErr ? "border-red-500/60" : "border-bg-border"}`}
                />
                {fTitleErr && <span className="font-mono text-[10px] text-red-400">{t("admin.tasks.form.titleRequired")}</span>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("admin.tasks.form.clientLabel")}</label>
                <select value={fClient} onChange={e => setFClient(e.target.value)}
                  className="bg-bg-card border border-bg-border rounded-sm px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60">
                  <option value="">{t("admin.tasks.form.noClient")}</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.full_name || c.email || "Unnamed"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("admin.tasks.form.developerLabel")}</label>
                <select value={fDeveloper} onChange={e => setFDeveloper(e.target.value)}
                  className="bg-bg-card border border-bg-border rounded-sm px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60">
                  <option value="">{t("admin.tasks.form.unassigned")}</option>
                  {developers.map(d => (
                    <option key={d.id} value={d.id}>{d.full_name ?? d.email}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("admin.tasks.form.priorityLabel")}</label>
                <select value={fPriority} onChange={e => setFPriority(e.target.value as Task["priority"])}
                  className="bg-bg-card border border-bg-border rounded-sm px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60">
                  <option value="low">{PRIORITY_META.low.label}</option>
                  <option value="medium">{PRIORITY_META.medium.label}</option>
                  <option value="high">{PRIORITY_META.high.label}</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("admin.tasks.form.dueDateLabel")}</label>
                <input type="date" value={fDue} onChange={e => setFDue(e.target.value)}
                  className="bg-bg-card border border-bg-border rounded-sm px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60" />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("admin.tasks.form.descriptionLabel")}</label>
                <textarea value={fDesc} onChange={e => setFDesc(e.target.value)} rows={2}
                  placeholder={t("admin.tasks.form.descriptionPlaceholder")}
                  className="bg-bg-card border border-bg-border rounded-sm px-3 py-2 font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 resize-none" />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button size="sm" onClick={createTask} disabled={saving || !fTitle.trim()}>
                  {saving ? t("admin.tasks.form.creating") : t("admin.tasks.form.create")}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Status filters */}
        <div className="flex gap-1 px-4 md:px-6 py-3 border-b border-bg-border shrink-0 overflow-x-auto">
          <button onClick={() => setFilter("all")}
            className={`px-3 py-2 min-h-[36px] font-mono text-[10px] tracking-widest uppercase rounded-sm transition-colors shrink-0 ${
              filter === "all" ? "bg-bg-card text-text-primary border border-bg-border" : "text-text-muted hover:text-text-primary"
            }`}>
            {t("admin.tasks.filters.all")} ({tasks.length})
          </button>
          {(["todo","in_progress","review","done"] as const).map(s => {
            const m = STATUS_META[s];
            return (
              <button key={s} onClick={() => setFilter(s)}
                className={`px-3 py-2 min-h-[36px] font-mono text-[10px] tracking-widest uppercase rounded-sm transition-colors shrink-0 ${
                  filter === s ? `${m.bg} ${m.text} border ${m.border}` : "text-text-muted hover:text-text-primary"
                }`}>
                {m.label} ({statusCounts[s] ?? 0})
              </button>
            );
          })}
        </div>

        {/* Task list */}
        <div className="flex-1 lg:overflow-y-auto px-4 md:px-6 py-4 flex flex-col gap-2">
          {loading && (
            <div className="font-mono text-xs text-text-muted animate-pulse pt-4">{t("admin.tasks.filters.loading")}</div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="border border-dashed border-bg-border rounded-sm py-12 text-center">
              <div className="font-mono text-xs text-text-muted">{t("admin.tasks.noTasks")}</div>
              <div className="font-mono text-[10px] text-text-muted opacity-60 mt-1">{t("admin.tasks.noTasksHint")}</div>
            </div>
          )}
          {filtered.map(task => {
            const sm = STATUS_META[task.status];
            const pm = PRIORITY_META[task.priority];
            const isActive = activeTask?.id === task.id;
            const clientName = task.profiles?.full_name ?? task.profiles?.email ?? task.leads?.name ?? null;

            return (
              <div
                key={task.id}
                onClick={() => openChat(task)}
                className={`border rounded-sm p-4 cursor-pointer transition-all ${
                  isActive
                    ? "border-cyan-primary/40 bg-cyan-primary/5"
                    : "border-bg-border bg-bg-surface hover:border-bg-border/80 hover:bg-bg-card"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <div className={`size-1.5 rounded-full shrink-0 ${pm.dot}`} />
                      <span className="font-body text-sm text-text-primary truncate">{task.title}</span>
                    </div>
                    {task.description && (
                      <p className="font-body text-xs text-text-muted truncate pl-3.5">{task.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 pl-3.5 flex-wrap">
                      {clientName && (
                        <span className="font-mono text-[10px] text-cyan-primary/80 flex items-center gap-1">
                          <span className="size-1 rounded-full bg-cyan-primary/60" />
                          {clientName}
                          {task.leads?.company && ` · ${task.leads.company}`}
                        </span>
                      )}
                      {task.developer && (
                        <span className="font-mono text-[10px] text-violet-400/80 flex items-center gap-1">
                          <span className="size-1 rounded-full bg-violet-400/60" />
                          {task.developer.full_name ?? task.developer.email}
                        </span>
                      )}
                      {task.due_date && (
                        <span className="font-mono text-[10px] text-text-muted">
                          {t("admin.tasks.due")} {new Date(task.due_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-text-muted">{timeAgo(task.created_at)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <select
                      value={task.status}
                      onChange={e => { e.stopPropagation(); void updateStatus(task.id, e.target.value as Task["status"]); }}
                      onClick={e => e.stopPropagation()}
                      className={`font-mono text-[10px] border rounded-sm px-2 py-0.5 bg-transparent focus:outline-none cursor-pointer ${sm.text} ${sm.border} ${sm.bg}`}
                    >
                      {(["todo","in_progress","review","done"] as const).map(s => (
                        <option key={s} value={s} className="bg-bg-surface text-text-primary">
                          {STATUS_META[s].label}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={e => { e.stopPropagation(); void deleteTask(task.id); }}
                      className="font-mono text-[10px] text-text-muted hover:text-red-400 transition-colors"
                    >
                      {t("admin.tasks.delete")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right panel — chat + details */}
      <div className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-bg-border flex flex-col bg-bg-surface min-h-[400px] lg:min-h-0">
        {!activeTask ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center">
              <div className="font-mono text-[10px] text-text-muted tracking-widest uppercase mb-1">{t("admin.tasks.chat.selectTask")}</div>
              <div className="font-mono text-[9px] text-text-muted opacity-60">{t("admin.tasks.chat.selectTaskHint")}</div>
            </div>
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="px-4 py-3 border-b border-bg-border shrink-0">
              <div className="font-mono text-[10px] text-text-muted tracking-widest uppercase mb-0.5">{t("admin.tasks.chat.taskChat")}</div>
              <div className="font-body text-sm text-text-primary font-medium truncate">{activeTask.title}</div>
              {(activeTask.profiles ?? activeTask.leads) && (
                <div className="font-mono text-[10px] text-cyan-primary/80 mt-0.5">
                  {activeTask.profiles?.full_name ?? activeTask.profiles?.email ?? activeTask.leads?.name}
                  {activeTask.leads?.company && ` · ${activeTask.leads.company}`}
                </div>
              )}
              {/* Developer assignment */}
              <div className="mt-2 flex items-center gap-2">
                <span className="font-mono text-[9px] text-text-muted">{t("admin.tasks.chat.dev")}</span>
                <select
                  value={activeTask.developer_id ?? ""}
                  onChange={e => void assignDeveloper(activeTask.id, e.target.value || null)}
                  className="flex-1 bg-bg-card border border-bg-border font-mono text-[9px] text-text-primary px-2 py-1 focus:outline-none focus:border-violet-400/60"
                >
                  <option value="">{t("admin.tasks.form.unassigned")}</option>
                  {developers.map(d => (
                    <option key={d.id} value={d.id}>{d.full_name ?? d.email}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2">
              {msgsLoading && (
                <div className="font-mono text-[10px] text-text-muted animate-pulse text-center pt-4">{t("admin.tasks.chat.loading")}</div>
              )}
              {!msgsLoading && messages.length === 0 && (
                <div className="font-mono text-[10px] text-text-muted text-center pt-6 opacity-60">
                  {t("admin.tasks.chat.noMessages")}
                </div>
              )}
              {messages.map(msg => (
                <div key={msg.id} className={`flex flex-col gap-0.5 ${msg.sender_role === "admin" ? "items-end" : "items-start"}`}>
                  {msg.sender_role !== "admin" && (
                    <span className="font-mono text-[9px] text-text-muted px-1">
                      {msg.sender_role === "developer" ? (msg.profiles?.full_name ?? "Dev") : t("admin.tasks.chat.client")}
                    </span>
                  )}
                  <div className={`max-w-[85%] px-3 py-2 rounded-sm font-body text-xs leading-relaxed ${
                    msg.sender_role === "admin"
                      ? "bg-cyan-primary text-bg-base"
                      : msg.sender_role === "developer"
                      ? "bg-violet-500/20 border border-violet-500/30 text-text-primary"
                      : "bg-bg-card border border-bg-border text-text-primary"
                  }`}>
                    {msg.content}
                  </div>
                  <span className="font-mono text-[9px] text-text-muted px-1">{timeAgo(msg.created_at)}</span>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Message input */}
            <div className="border-t border-bg-border p-3 shrink-0">
              <div className="flex gap-2">
                <input
                  value={msgInput}
                  onChange={e => setMsgInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !e.shiftKey && void sendMessage()}
                  placeholder={t("admin.tasks.chat.messagePlaceholder")}
                  className="flex-1 bg-bg-card border border-bg-border rounded-sm px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
                />
                <button
                  onClick={sendMessage}
                  disabled={sendingMsg || !msgInput.trim()}
                  className="px-3 py-2 min-h-[44px] bg-cyan-primary text-bg-base font-mono text-[10px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors disabled:opacity-40 rounded-sm"
                >
                  {t("admin.tasks.chat.send")}
                </button>
              </div>
              <div className="font-mono text-[9px] text-text-muted mt-1.5 opacity-60">{t("admin.tasks.chat.enterToSend")}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
