"use client";

import { useEffect, useRef, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "review" | "done";
  priority: "low" | "medium" | "high";
  due_date: string | null;
  created_at: string;
  developer_name: string | null;
}

interface Message {
  id: string;
  sender_role: "admin" | "client" | "developer";
  content: string;
  created_at: string;
  profiles: { full_name: string | null } | null;
}

const STATUS_META = {
  todo:        { label: "To Do",       text: "text-gray-400",    border: "border-gray-500/30",   bg: "bg-gray-500/10"   },
  in_progress: { label: "In Progress", text: "text-yellow-400",  border: "border-yellow-500/30", bg: "bg-yellow-500/10" },
  review:      { label: "Review",      text: "text-orange-400",  border: "border-orange-500/30", bg: "bg-orange-500/10" },
  done:        { label: "Done",        text: "text-cyan-primary", border: "border-cyan-500/30",  bg: "bg-cyan-500/10"   },
};

const PRIORITY_DOT: Record<Task["priority"], string> = {
  low: "bg-gray-500", medium: "bg-yellow-400", high: "bg-red-400",
};

const STAGE_PROGRESS: Record<Task["status"], number> = {
  todo: 10, in_progress: 40, review: 75, done: 100,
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

export default function ClientTasksPage() {
  const t = useT();
  const [tasks, setTasks]       = useState<Task[]>([]);
  const [loading, setLoading]   = useState(true);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [msgInput, setMsgInput] = useState("");
  const [sending, setSending]   = useState(false);
  const [msgsLoading, setMsgsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/client/tasks")
      .then(r => r.json())
      .then(d => setTasks(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  // Real-time: status/assignment updates from developer/admin
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("client-tasks-rt")
      .on(
        "postgres_changes" as any, // eslint-disable-line @typescript-eslint/no-explicit-any
        { event: "UPDATE", schema: "public", table: "client_tasks" },
        (payload: unknown) => {
          const updated = (payload as { new: Task }).new;
          setTasks(prev => prev.map(t => t.id === updated.id ? { ...t, ...updated } : t));
          setActiveTask(prev => prev?.id === updated.id ? { ...prev, ...updated } : prev);
        },
      )
      .on(
        "postgres_changes" as any, // eslint-disable-line @typescript-eslint/no-explicit-any
        { event: "INSERT", schema: "public", table: "client_tasks" },
        (payload: unknown) => {
          // Re-fetch to get developer_name enrichment
          fetch("/api/client/tasks")
            .then(r => r.json())
            .then(d => { if (Array.isArray(d)) setTasks(d as Task[]); })
            .catch(() => {});
          void payload;
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Real-time: new messages from admin/developer
  useEffect(() => {
    if (!activeTask) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`client-task-msgs-${activeTask.id}`)
      .on(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        "postgres_changes" as any,
        { event: "INSERT", schema: "public", table: "task_messages", filter: `task_id=eq.${activeTask.id}` },
        (payload: { new: Message }) => {
          setMessages(prev => {
            if (prev.some(m => m.id === payload.new.id)) return prev;
            return [...prev, payload.new];
          });
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [activeTask?.id]);

  async function openTask(task: Task) {
    setActiveTask(task);
    setMessages([]);
    setMsgsLoading(true);
    const r = await fetch(`/api/client/tasks/${task.id}/messages`);
    const data = await r.json() as Message[];
    setMessages(Array.isArray(data) ? data : []);
    setMsgsLoading(false);
  }

  async function sendMessage() {
    if (!msgInput.trim() || !activeTask || sending) return;
    setSending(true);
    const r = await fetch(`/api/client/tasks/${activeTask.id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: msgInput.trim() }),
    });
    if (r.ok) {
      const msg = await r.json() as Message;
      setMessages(prev => [...prev, msg]);
      setMsgInput("");
    }
    setSending(false);
  }

  const doneCount = tasks.filter(t => t.status === "done").length;
  const totalProgress = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] md:h-[100dvh] overflow-hidden">
      {/* Left — task list */}
      <div className={`flex-col flex-1 min-w-0 overflow-hidden ${activeTask ? "hidden md:flex" : "flex"}`}>
        <div className="px-4 md:px-8 pt-6 md:pt-8 pb-4 md:pb-6 border-b border-bg-border shrink-0">
          <BracketLabel variant="cyan">{t("dashboard.taskPage.badge")}</BracketLabel>
          <h1 className="font-display text-xl md:text-2xl font-black text-text-primary tracking-tight mt-1">{t("dashboard.taskPage.heading")}</h1>
          <p className="font-mono text-[10px] text-text-muted mt-1">{t("dashboard.taskPage.subtitle")}</p>
        </div>

        {/* Overall progress */}
        {tasks.length > 0 && (
          <div className="px-4 md:px-8 py-3 md:py-4 border-b border-bg-border shrink-0 flex items-center gap-4">
            <div className="flex-1 h-1 bg-bg-border rounded-full overflow-hidden max-w-xs">
              <div
                className="h-full bg-cyan-primary rounded-full transition-all duration-500"
                style={{ width: `${totalProgress}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-text-muted">
              {doneCount}/{tasks.length} {t("dashboard.taskPage.completed")} · {totalProgress}%
            </span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4 md:py-6 flex flex-col gap-3">
          {loading && (
            <div className="font-mono text-xs text-text-muted animate-pulse">{t("dashboard.taskPage.loading")}</div>
          )}
          {!loading && tasks.length === 0 && (
            <div className="border border-dashed border-bg-border rounded-sm py-16 text-center">
              <div className="font-mono text-xs text-text-muted">{t("dashboard.taskPage.noTasks")}</div>
              <div className="font-mono text-[10px] text-text-muted opacity-60 mt-1">{t("dashboard.taskPage.noTasksHint")}</div>
            </div>
          )}
          {tasks.map(task => {
            const sm = STATUS_META[task.status];
            const isActive = activeTask?.id === task.id;
            const progress = STAGE_PROGRESS[task.status];

            return (
              <div
                key={task.id}
                onClick={() => openTask(task)}
                className={`border rounded-sm p-4 md:p-5 cursor-pointer transition-all ${
                  isActive
                    ? "border-cyan-primary/40 bg-cyan-primary/5"
                    : "border-bg-border bg-bg-surface hover:border-bg-border/60 hover:bg-bg-card"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <div className={`size-1.5 rounded-full shrink-0 ${PRIORITY_DOT[task.priority]}`} />
                      <span className="font-body text-sm text-text-primary font-medium">{task.title}</span>
                    </div>
                    {task.description && (
                      <p className="font-body text-xs text-text-muted mb-3 pl-3.5 leading-relaxed">{task.description}</p>
                    )}
                    {/* Progress bar */}
                    <div className="pl-3.5 flex items-center gap-3">
                      <div className="flex-1 h-1 bg-bg-border rounded-full overflow-hidden max-w-[180px]">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${progress}%`, background: progress === 100 ? "#00d4d0" : "#facc15" }}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-text-muted">{progress}%</span>
                    </div>
                    <div className="pl-3.5 mt-2 flex items-center gap-3 flex-wrap">
                      {task.developer_name && (
                        <span className="font-mono text-[9px] text-violet-400/80 flex items-center gap-1">
                          <span className="size-1 rounded-full bg-violet-400/60" />
                          {task.developer_name}
                        </span>
                      )}
                      {task.due_date && (
                        <span className="font-mono text-[10px] text-text-muted">
                          {t("dashboard.taskPage.due")} {new Date(task.due_date).toLocaleDateString("en-US", { month: "long", day: "numeric" })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <span className={`font-mono text-[10px] border rounded-sm px-2 py-1 ${sm.text} ${sm.border} ${sm.bg}`}>
                      {sm.label}
                    </span>
                  </div>
                </div>
                {isActive && (
                  <div className="mt-3 pt-3 border-t border-cyan-primary/20 font-mono text-[10px] text-cyan-primary/70">
                    {t("dashboard.taskPage.chatOpen")}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right — chat */}
      <div className={`w-full md:w-80 md:shrink-0 md:border-l border-bg-border flex-col bg-bg-surface ${activeTask ? "flex" : "hidden md:flex"}`}>
        {!activeTask ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center">
              <div className="font-mono text-[10px] text-text-muted tracking-widest uppercase mb-1">{t("dashboard.taskPage.noTaskSelected")}</div>
              <div className="font-mono text-[9px] text-text-muted opacity-60">{t("dashboard.taskPage.clickToChat")}</div>
            </div>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-bg-border shrink-0 flex items-start gap-3">
              <button
                onClick={() => setActiveTask(null)}
                className="md:hidden shrink-0 min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center font-mono text-[14px] text-text-muted hover:text-text-primary"
                aria-label="Back to tasks"
              >
                ←
              </button>
              <div className="flex-1 min-w-0">
                <div className="font-mono text-[9px] text-text-muted uppercase tracking-widest mb-1">{t("dashboard.taskPage.chatWithTeam")}</div>
                <div className="font-body text-sm text-text-primary font-medium leading-snug break-words">{activeTask.title}</div>
                <div className={`mt-1.5 font-mono text-[10px] ${STATUS_META[activeTask.status].text}`}>
                  {STATUS_META[activeTask.status].label}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2.5">
              {msgsLoading && (
                <div className="font-mono text-[10px] text-text-muted animate-pulse text-center pt-4">{t("dashboard.taskPage.loading")}</div>
              )}
              {!msgsLoading && messages.length === 0 && (
                <div className="font-mono text-[10px] text-text-muted text-center pt-6 opacity-60 leading-relaxed">
                  {t("dashboard.taskPage.noMessages")}<br />{t("dashboard.taskPage.sendToTeam")}
                </div>
              )}
              {messages.map(msg => (
                <div key={msg.id} className={`flex flex-col gap-0.5 ${msg.sender_role === "client" ? "items-end" : "items-start"}`}>
                  <div className="flex items-center gap-2 px-1">
                    <span className="font-mono text-[9px] text-text-muted">
                      {msg.sender_role === "client" ? t("dashboard.taskPage.you")
                        : msg.profiles?.full_name
                        ?? (msg.sender_role === "developer" ? t("dashboard.taskPage.developer") : t("dashboard.taskPage.team"))}
                    </span>
                  </div>
                  <div className={`max-w-[85%] px-3 py-2 rounded-sm font-body text-xs leading-relaxed ${
                    msg.sender_role === "client"
                      ? "bg-cyan-primary text-bg-base"
                      : "bg-bg-card border border-bg-border text-text-primary"
                  }`}>
                    {msg.content}
                  </div>
                  <span className="font-mono text-[9px] text-text-muted px-1">{timeAgo(msg.created_at)}</span>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-bg-border p-3 shrink-0">
              <div className="flex gap-2">
                <input
                  value={msgInput}
                  onChange={e => setMsgInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !e.shiftKey && void sendMessage()}
                  placeholder={t("dashboard.taskPage.askTeam")}
                  className="flex-1 bg-bg-card border border-bg-border rounded-sm px-3 py-2 font-body text-xs text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
                />
                <button
                  onClick={sendMessage}
                  disabled={sending || !msgInput.trim()}
                  className="px-3 py-2 bg-cyan-primary text-bg-base font-mono text-[10px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors disabled:opacity-40 rounded-sm"
                >
                  {t("dashboard.taskPage.send")}
                </button>
              </div>
              <div className="font-mono text-[9px] text-text-muted mt-1.5 opacity-60">{t("dashboard.taskPage.enterToSend")}</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
