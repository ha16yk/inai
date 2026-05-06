"use client";

import { createClient } from "@/lib/supabase/client";
import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import { apiFetch } from "@/lib/api/client";

// ── Types ─────────────────────────────────────────────────────────────────────

interface TextMsg {
  id:         string;
  role:       "client" | "agent" | "developer";
  content:    string;
  created_at: string;
}

interface StoryProject {
  id:                   string;
  solution_name:        string;
  stage:                string;
  stage_description:    string | null;
  estimated_completion: string | null;
}

interface StoryMsg {
  id:         string;
  role:       "story";
  project:    StoryProject;
  created_at: string;
}

type Msg = TextMsg | StoryMsg;

// ── Stage card (story mode) ───────────────────────────────────────────────────

function StageCard({ project }: { project: StoryProject }) {
  const t = useT();

  const ALL_STAGES = [
    { id: "development",   label: t("chat.widget.stages.development"),   desc: t("chat.widget.stageDesc.development")   },
    { id: "testing",       label: t("chat.widget.stages.testing"),       desc: t("chat.widget.stageDesc.testing")       },
    { id: "client_review", label: t("chat.widget.stages.client_review"), desc: t("chat.widget.stageDesc.client_review") },
    { id: "live",          label: t("chat.widget.stages.live"),          desc: t("chat.widget.stageDesc.live")          },
    { id: "maintenance",   label: t("chat.widget.stages.maintenance"),   desc: t("chat.widget.stageDesc.maintenance")   },
  ];

  const currentIdx  = ALL_STAGES.findIndex((s) => s.id === project.stage);
  const progressPct = Math.round(((currentIdx + 1) / ALL_STAGES.length) * 100);

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex items-center justify-between mb-1">
        <span className="font-display text-xs font-black text-text-primary">{project.solution_name}</span>
        <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase">{progressPct}% {t("chat.widget.done")}</span>
      </div>

      {/* Progress bar */}
      <div className="h-0.5 w-full bg-bg-border rounded-full overflow-hidden mb-2">
        <motion.div
          className="h-full rounded-full"
          style={{ background: "#00d4d0" }}
          initial={{ width: 0 }}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: ALL_STAGES.length * 0.1 + 0.2 }}
        />
      </div>

      {/* Stage cards */}
      {ALL_STAGES.map((s, i) => {
        const isCurrent = i === currentIdx;
        const isDone    = i < currentIdx;
        const statusLabel = isDone ? t("chat.widget.status.completed") : isCurrent ? t("chat.widget.status.inProgress") : t("chat.widget.status.pending");
        const dotColor    = isDone ? "#10b981" : isCurrent ? "#00d4d0" : "#374151";
        const borderColor = isCurrent ? "#00d4d030" : isDone ? "#10b98120" : "#1a1a2e";
        const bgColor     = isCurrent ? "#00d4d008" : "transparent";

        return (
          <motion.div
            key={s.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-3 px-3 py-2.5 border"
            style={{ borderColor, background: bgColor }}
          >
            {/* Status dot */}
            <div className="relative shrink-0">
              <div
                className="w-2 h-2 rounded-full"
                style={{ background: dotColor }}
              />
              {isCurrent && (
                <motion.div
                  className="absolute inset-0 rounded-full"
                  style={{ background: dotColor }}
                  animate={{ scale: [1, 2], opacity: [0.5, 0] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                />
              )}
            </div>

            {/* Stage info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className="font-mono text-[9px] tracking-widest"
                  style={{ color: isCurrent ? "#00d4d0" : isDone ? "#9ca3af" : "#4b5563" }}
                >
                  {i + 1}. {s.label.toUpperCase()}
                </span>
                <span
                  className="font-mono text-[8px] shrink-0"
                  style={{ color: isDone ? "#10b981" : isCurrent ? "#00d4d0" : "#374151" }}
                >
                  {statusLabel}
                </span>
              </div>
              <span className="font-body text-[10px] text-text-muted leading-snug block mt-0.5">
                {s.desc}
              </span>
            </div>
          </motion.div>
        );
      })}

      {project.estimated_completion && (
        <div className="mt-1 font-mono text-[8px] text-text-muted tracking-widest">
          {t("chat.widget.estCompletion")}: {new Date(project.estimated_completion).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </div>
      )}
    </div>
  );
}

// ── Main widget ───────────────────────────────────────────────────────────────

export function ChatWidget() {
  const { user } = useAuth();
  const t        = useT();

  const GREETING = t("chat.widget.greeting");

  const QUICK_CHIPS = [
    { label: t("chat.widget.chips.showProject"),   story: true  },
    { label: t("chat.widget.chips.projectStatus"), story: false },
    { label: t("chat.widget.chips.pricing"),       story: false },
    { label: t("chat.widget.chips.bookCall"),      story: false },
  ];

  const [open, setOpen]           = useState(false);
  const [messages, setMessages]   = useState<Msg[]>([]);
  const [input, setInput]         = useState("");
  const [sending, setSending]     = useState(false);
  const [loaded, setLoaded]       = useState(false);
  const [unread, setUnread]       = useState(0);
  const [showTooltip, setTooltip] = useState(false);
  const [isHovered, setHovered]   = useState(false);
  const [storyLoading, setStoryLoading] = useState(false);

  const bottomRef    = useRef<HTMLDivElement>(null);
  const inputRef     = useRef<HTMLInputElement>(null);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout>>();
  const openRef      = useRef(open);

  // Keep openRef in sync so the realtime callback always reads current open state
  useEffect(() => { openRef.current = open; }, [open]);

  // Load history + realtime subscription (never re-run on open toggle)
  useEffect(() => {
    if (!user || loaded) return;
    setLoaded(true);
    const supabase = createClient();

    supabase
      .from("support_messages")
      .select("id, role, content, created_at")
      .eq("client_id", user.id)
      .order("created_at", { ascending: true })
      .limit(60)
      .then(({ data }) => { if (data?.length) setMessages(data as TextMsg[]); });

    const channel = supabase
      .channel(`chat_widget:${user.id}`)
      .on("postgres_changes" as const,
        { event: "INSERT", schema: "public", table: "support_messages", filter: `client_id=eq.${user.id}` },
        (payload: { new: TextMsg }) => {
          setMessages((prev) => {
            if (prev.some((m) => m.id === payload.new.id)) return prev;
            // agent replies come directly from the API response — skip realtime duplicates
            if (payload.new.role === "agent") return prev;
            if (!openRef.current && payload.new.role !== "client") setUnread((n) => n + 1);
            return [...prev, payload.new];
          });
        })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [user, loaded]);

  // Scroll to bottom
  useEffect(() => {
    if (open) { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); setUnread(0); }
  }, [messages, open]);

  // Focus input on open
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 200);
  }, [open]);

  // Tooltip: show after 2s of not being open
  useEffect(() => {
    if (open) { clearTimeout(tooltipTimer.current); setTooltip(false); return; }
    tooltipTimer.current = setTimeout(() => setTooltip(true), 2000);
    return () => clearTimeout(tooltipTimer.current);
  }, [open]);

  // ── Story mode ─────────────────────────────────────────────────────────────

  const triggerStoryMode = useCallback(async () => {
    if (!user) return;
    setStoryLoading(true);
    try {
      const res  = await fetch("/api/client/overview");
      const data = await res.json() as { projects?: StoryProject[] };
      const proj = data.projects?.[0];
      if (!proj) {
        setMessages((prev) => [...prev, {
          id: `a-${Date.now()}`, role: "agent" as const,
          content: t("chat.widget.noProject"),
          created_at: new Date().toISOString(),
        }]);
        return;
      }

      const stageLabels: Record<string, string> = {
        development:   t("chat.widget.stages.development"),
        testing:       t("chat.widget.stages.testing"),
        client_review: t("chat.widget.stages.client_review"),
        live:          t("chat.widget.stages.live"),
        maintenance:   t("chat.widget.stages.maintenance"),
      };

      const intro: TextMsg = {
        id: `intro-${Date.now()}`, role: "agent",
        content: t("chat.widget.storyIntro"),
        created_at: new Date().toISOString(),
      };
      const story: StoryMsg = {
        id: `story-${Date.now()}`, role: "story",
        project: proj, created_at: new Date().toISOString(),
      };
      const currentStageName = stageLabels[proj.stage] ?? proj.stage;
      const followUp: TextMsg = {
        id: `fu-${Date.now()}`, role: "agent",
        content: `You're currently in the **${currentStageName}** phase. ${proj.stage_description ?? "Our team is actively working on your solution."} Need any clarification or want to discuss next steps?`,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, intro, story, followUp]);

      // Log stage view event for analytics (fire-and-forget)
      fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event:      "stage_view",
          page:       "/dashboard",
          session_id: `chat-${user.id}`,
          visitor_id: user.id,
          properties: {
            project_id:    proj.id,
            solution_name: proj.solution_name,
            current_stage: proj.stage,
            trigger:       "story_mode",
          },
        }),
      }).catch(() => { /* non-blocking */ });
    } catch {
      setMessages((prev) => [...prev, {
        id: `a-${Date.now()}`, role: "agent" as const,
        content: t("chat.widget.errorLoad"),
        created_at: new Date().toISOString(),
      }]);
    } finally {
      setStoryLoading(false);
    }
  }, [user]);

  // ── Send message ───────────────────────────────────────────────────────────

  const send = useCallback(async (quickText?: string) => {
    const text = (quickText ?? input).trim();
    if (!text || sending || !user) return;
    setInput("");
    setSending(true);

    const userMsg: TextMsg = {
      id: `opt-${Date.now()}`, role: "client",
      content: text, created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await apiFetch("/api/chat/message", { method: "POST", body: JSON.stringify({ message: text }) });
      let reply: string;
      if (res.status === 429) {
        reply = t("chat.widget.rateLimited");
      } else {
        const data = await res.json().catch(() => ({})) as { reply?: string; error?: string };
        reply = data.reply ?? (data.error ? `Sorry — ${data.error}` : t("chat.widget.errorSend"));
      }
      setMessages((prev) => [...prev, {
        id: `a-${Date.now()}`, role: "agent" as const,
        content: reply, created_at: new Date().toISOString(),
      }]);
    } catch {
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== userMsg.id),
        { id: `err-${Date.now()}`, role: "agent" as const, content: t("chat.widget.errorSend"), created_at: new Date().toISOString() },
      ]);
    } finally {
      setSending(false);
    }
  }, [input, sending, user, triggerStoryMode]);

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }

  function handleFabClick() {
    setTooltip(false);
    clearTimeout(tooltipTimer.current);
    setOpen((o) => !o);
  }

  if (!user) return null;

  const hasHistory = messages.length > 0;

  return (
    <>
      {/* ── Chat panel ───────────────────────────────────────────────────── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 16 }}
            animate={{ opacity: 1, scale: 1,    y: 0  }}
            exit={{   opacity: 0, scale: 0.88, y: 16  }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="fixed bottom-20 right-5 z-50 flex flex-col border border-bg-border bg-bg-card shadow-2xl overflow-hidden"
            style={{ width: "min(370px, calc(100vw - 20px))", height: "min(520px, calc(100vh - 120px))", maxHeight: "calc(100vh - 100px)", transformOrigin: "bottom right" }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-4 py-3 border-b border-bg-border shrink-0"
              style={{ background: "linear-gradient(135deg, #050508 0%, #0a0a18 100%)" }}
            >
              <div className="flex items-center gap-3">
                <div className="relative w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: "#00d4d0" }}>
                  <span className="font-mono text-[10px] font-black" style={{ color: "#050508" }}>AI</span>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2"
                    style={{ borderColor: "#050508" }} />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[10px] text-text-primary tracking-widest font-bold">{t("chat.widget.title")}</span>
                  <span className="font-mono text-[8px] text-emerald-400 tracking-widest">{t("chat.widget.online")}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {messages.length > 0 && (
                  <button onClick={() => setMessages([])}
                    className="font-mono text-[7px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors px-1.5 py-0.5 border border-bg-border">
                    {t("chat.assistant.newChat")}
                  </button>
                )}
                <button onClick={() => setOpen(false)}
                  className="text-text-muted hover:text-text-primary transition-colors font-mono text-lg leading-none">×</button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
              {!hasHistory && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
                  <div className="max-w-[88%] px-3.5 py-2.5 border font-body text-xs text-text-secondary leading-relaxed"
                    style={{ background: "#0d0d18", borderColor: "#1a1a2e" }}>
                    <span className="font-mono text-[7px] text-cyan-primary block mb-1.5 tracking-widest uppercase">{t("chat.widget.title")}</span>
                    {GREETING}
                  </div>
                </motion.div>
              )}

              <AnimatePresence initial={false}>
                {messages.map((m) => (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className={`flex ${m.role === "client" ? "justify-end" : "justify-start"}`}
                  >
                    {m.role === "story" ? (
                      /* Story mode card */
                      <div className="w-full px-3.5 py-3 border"
                        style={{ background: "#0d0d18", borderColor: "#1a1a2e" }}>
                        <span className="font-mono text-[7px] text-cyan-primary block mb-3 tracking-widest uppercase">
                          {t("chat.widget.storyIntroLabel")}
                        </span>
                        <StageCard project={m.project} />
                      </div>
                    ) : (
                      /* Normal message bubble */
                      <div
                        className="max-w-[88%] px-3.5 py-2.5 font-body text-xs leading-relaxed"
                        style={
                          m.role === "client"
                            ? { background: "#00d4d0", color: "#050508" }
                            : { background: "#0d0d18", border: "1px solid #1a1a2e", color: "#c8d4e0" }
                        }
                      >
                        {m.role === "agent" && (
                          <span className="font-mono text-[7px] text-cyan-primary block mb-1.5 tracking-widest uppercase">{t("chat.widget.title")}</span>
                        )}
                        {m.role === "developer" && (
                          <span className="font-mono text-[7px] text-violet-400 block mb-1.5 tracking-widest uppercase">{t("chat.widget.yourDeveloper")}</span>
                        )}
                        {m.content}
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>

              {/* Typing / loading indicator */}
              {(sending || storyLoading) && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start">
                  <div className="px-3.5 py-2.5" style={{ background: "#0d0d18", border: "1px solid #1a1a2e" }}>
                    <div className="flex gap-1 items-center h-3">
                      {[0, 1, 2].map((i) => (
                        <motion.div key={i} className="w-1.5 h-1.5 rounded-full"
                          style={{ background: "#00d4d0" }}
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 0.7, delay: i * 0.15, repeat: Infinity }} />
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Quick chips */}
            {!hasHistory && (
              <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
                {QUICK_CHIPS.map((c) => (
                  <button key={c.label}
                    onClick={() => c.story ? void triggerStoryMode() : void send(c.label)}
                    disabled={sending || storyLoading}
                    className="font-mono text-[8px] px-2.5 py-1 border border-bg-border text-text-muted hover:border-cyan-primary/50 hover:text-cyan-primary transition-colors tracking-widest disabled:opacity-40">
                    {c.label}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="flex border-t border-bg-border shrink-0">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder={t("chat.widget.placeholder")}
                disabled={sending || storyLoading}
                className="flex-1 bg-bg-surface px-4 py-3 font-body text-sm text-text-primary placeholder:text-text-muted outline-none disabled:opacity-60"
              />
              <button
                onClick={() => void send()}
                disabled={!input.trim() || sending || storyLoading}
                className="px-4 font-mono text-sm font-bold transition-all disabled:opacity-30 hover:opacity-80"
                style={{ background: "#00d4d0", color: "#050508" }}
              >↑</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Tooltip ──────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showTooltip && !open && (
          <motion.div
            initial={{ opacity: 0, x: 8, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 8, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-[78px] right-16 z-50 px-3 py-2 border border-bg-border bg-bg-card shadow-lg pointer-events-none"
          >
            <span className="font-body text-xs text-text-secondary whitespace-nowrap">
              {t("chat.widget.tooltip")}
            </span>
            <div className="absolute right-[-5px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 bg-bg-card border-r border-t border-bg-border rotate-45" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── FAB button ───────────────────────────────────────────────────── */}
      <motion.button
        onClick={handleFabClick}
        onHoverStart={() => setHovered(true)}
        onHoverEnd={() => setHovered(false)}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.88 }}
        transition={{ type: "spring", stiffness: 500, damping: 26 }}
        className="fixed bottom-5 right-5 z-50 flex items-center justify-center shadow-xl"
        style={{
          width: 56, height: 56,
          borderRadius: "50%",
          background: open ? "#0d0d18" : "#00d4d0",
          border: open ? "1px solid #1a1a2e" : "none",
          boxShadow: open
            ? "none"
            : isHovered
            ? "0 0 28px rgba(0,212,208,0.55), 0 4px 20px rgba(0,0,0,0.4)"
            : "0 0 16px rgba(0,212,208,0.25), 0 4px 16px rgba(0,0,0,0.4)",
        }}
        aria-label={t("chat.widget.openWidget")}
      >
        {/* Pulse ring */}
        {!open && (
          <motion.span
            className="absolute inset-0 rounded-full pointer-events-none"
            animate={isHovered
              ? { boxShadow: "0 0 0 0 rgba(0,212,208,0)" }
              : { boxShadow: ["0 0 0 0 rgba(0,212,208,0.45)", "0 0 0 18px rgba(0,212,208,0)"] }
            }
            transition={isHovered
              ? { duration: 0.2 }
              : { duration: 2, repeat: Infinity, repeatDelay: 1, ease: "easeOut" }
            }
          />
        )}

        {/* Icon morph */}
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.span key="x"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0,   opacity: 1 }}
              exit={   { rotate: 90,  opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="font-mono text-xl text-text-muted leading-none">×</motion.span>
          ) : (
            <motion.span key="chat"
              initial={{ scale: 0.6, opacity: 0, rotate: -15 }}
              animate={{ scale: 1,   opacity: 1, rotate: 0   }}
              exit={   { scale: 0.6, opacity: 0, rotate: 15  }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
                  stroke="#050508" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="9"  cy="10" r="1.1" fill="#050508" />
                <circle cx="12" cy="10" r="1.1" fill="#050508" />
                <circle cx="15" cy="10" r="1.1" fill="#050508" />
              </svg>
            </motion.span>
          )}
        </AnimatePresence>

        {/* Unread badge */}
        {unread > 0 && !open && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 20 }}
            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center font-mono text-[8px] text-white font-black">
            {unread > 9 ? "9+" : unread}
          </motion.span>
        )}
      </motion.button>
    </>
  );
}
