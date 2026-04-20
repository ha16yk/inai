"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/hooks/useAuth";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
}

/* Parse [label](/path) and https:// links inside a message */
function renderContent(text: string) {
  const parts: React.ReactNode[] = [];
  const linkRe = /\[([^\]]+)\]\((\/[^\)]*|https?:\/\/[^\)]*)\)/g;
  let last = 0, i = 0, m: RegExpExecArray | null;

  while ((m = linkRe.exec(text)) !== null) {
    if (m.index > last) parts.push(<span key={i++}>{text.slice(last, m.index)}</span>);
    const isExternal = m[2].startsWith("http");
    parts.push(
      isExternal
        ? <a key={i++} href={m[2]} target="_blank" rel="noopener noreferrer"
            className="underline decoration-dotted hover:no-underline" style={{ color: "#00d4d0" }}>{m[1]}</a>
        : <Link key={i++} href={m[2]}
            className="underline decoration-dotted hover:no-underline" style={{ color: "#00d4d0" }}>{m[1]}</Link>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(<span key={i++}>{text.slice(last)}</span>);
  return parts;
}

const QUICK_ACTIONS = [
  { label: "Browse solutions",      msg: "What AI solutions do you offer?"            },
  { label: "Get a recommendation",  msg: "Which solution is right for my business?"   },
  { label: "How much does it cost?", msg: "What does an AI solution cost?"             },
  { label: "Book a call",           msg: "How do I book a discovery call?"             },
];

const GREETING: Msg = {
  id:      "greeting",
  role:    "assistant",
  content: "Hi! I'm InAI Assistant — your guide to finding the right AI solution. I can help you explore what we offer, find the right fit for your business, or answer any questions. What can I help you with?",
};

/* ── Pages where the widget should NOT appear ── */
const HIDDEN_PATHS = ["/admin", "/developer", "/dashboard", "/auth"];

function generateSessionToken() {
  return `ast-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AssistantWidget() {
  const pathname           = usePathname();
  const { user }           = useAuth();
  const [open, setOpen]    = useState(false);
  const [msgs, setMsgs]    = useState<Msg[]>([GREETING]);
  const [input, setInput]  = useState("");
  const [busy, setBusy]    = useState(false);
  const [unread, setUnread] = useState(0);
  const bottomRef          = useRef<HTMLDivElement>(null);
  const inputRef           = useRef<HTMLInputElement>(null);
  const sessionToken       = useRef(generateSessionToken());

  /* Hide on app routes or when user is logged in (ChatWidget handles authenticated users) */
  const hidden = !!user || HIDDEN_PATHS.some((p) => pathname.startsWith(p));

  /* Scroll to bottom on new messages */
  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      setUnread(0);
    }
  }, [msgs, open]);

  /* Focus input when opened */
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150);
  }, [open]);

  const send = useCallback(async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    setInput("");
    setBusy(true);

    const userMsg: Msg = { id: `u-${Date.now()}`, role: "user", content };
    setMsgs((prev) => [...prev, userMsg]);

    /* Build message history for API */
    const history = [...msgs, userMsg]
      .filter((m) => m.id !== "greeting")
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch("/api/assistant", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ messages: history, session_token: sessionToken.current }),
      });

      const data = await res.json() as { reply?: string };
      const reply = data.reply ?? "Sorry, something went wrong. Please try again.";

      const assistantMsg: Msg = { id: `a-${Date.now()}`, role: "assistant", content: reply };
      setMsgs((prev) => [...prev, assistantMsg]);
      if (!open) setUnread((n) => n + 1);
    } catch {
      setMsgs((prev) => [...prev, {
        id: `err-${Date.now()}`,
        role: "assistant",
        content: "I couldn't connect right now. Please try again or email us at hello@inai.am.",
      }]);
    } finally {
      setBusy(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, busy, msgs, open]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  };

  if (hidden) return null;

  const isNew = msgs.length === 1; /* Only greeting shown */

  return (
    <>
      {/* ── Chat panel ── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0,  scale: 1    }}
            exit={   { opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-20 right-5 z-50 flex flex-col border border-bg-border bg-bg-card shadow-2xl overflow-hidden"
            style={{ width: "min(380px, calc(100vw - 20px))", height: "min(520px, calc(100vh - 120px))", maxHeight: "calc(100vh - 100px)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-bg-border bg-bg-surface shrink-0">
              <div className="flex items-center gap-3">
                {/* Avatar */}
                <div className="w-8 h-8 flex items-center justify-center border border-cyan-primary/40 bg-cyan-primary/10"
                  style={{ fontFamily: "monospace" }}>
                  <span className="text-[10px] font-black text-cyan-primary">AI</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-[10px] text-text-primary tracking-widest">InAI Assistant</span>
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    <span className="font-mono text-[8px] text-emerald-400 tracking-widest">Online · Powered by Gemini</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {msgs.length > 1 && (
                  <button onClick={() => setMsgs([GREETING])}
                    className="font-mono text-[7px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors px-1.5 py-0.5 border border-bg-border hover:border-bg-border/80">
                    New chat
                  </button>
                )}
                <button onClick={() => setOpen(false)}
                  className="text-text-muted hover:text-text-primary transition-colors font-mono text-base leading-none ml-1">
                  ×
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {msgs.map((m) => (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18 }}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className="max-w-[88%] px-3.5 py-2.5 font-body text-xs leading-relaxed"
                      style={
                        m.role === "user"
                          ? { background: "#00d4d0", color: "#050508" }
                          : { background: "#0d0d18", border: "1px solid #1a1a2e", color: "#c8d4e0" }
                      }
                    >
                      {m.role === "assistant" && (
                        <span className="font-mono text-[7px] text-cyan-primary block mb-1.5 tracking-widest uppercase">
                          InAI Assistant
                        </span>
                      )}
                      <span className="leading-relaxed">{renderContent(m.content)}</span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {/* Typing indicator */}
              {busy && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start">
                  <div className="px-3.5 py-2.5" style={{ background: "#0d0d18", border: "1px solid #1a1a2e" }}>
                    <div className="flex gap-1 items-center h-3">
                      {[0, 1, 2].map((i) => (
                        <motion.div key={i}
                          className="w-1.5 h-1.5 rounded-full bg-cyan-primary"
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 0.7, delay: i * 0.15, repeat: Infinity }}
                        />
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Quick actions — only shown on fresh chat */}
            {isNew && (
              <div className="px-4 pb-3 flex flex-wrap gap-1.5 shrink-0">
                {QUICK_ACTIONS.map((q) => (
                  <button
                    key={q.label}
                    onClick={() => void send(q.msg)}
                    disabled={busy}
                    className="font-mono text-[8px] px-2.5 py-1 border border-bg-border text-text-muted hover:border-cyan-primary/50 hover:text-cyan-primary transition-colors tracking-widest disabled:opacity-40"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            )}

            {/* Input bar */}
            <div className="flex border-t border-bg-border shrink-0">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Ask me anything about InAI..."
                disabled={busy}
                className="flex-1 bg-bg-surface px-4 py-3 font-body text-sm text-text-primary placeholder:text-text-muted outline-none disabled:opacity-60"
              />
              <button
                onClick={() => void send()}
                disabled={!input.trim() || busy}
                className="px-4 font-mono text-sm font-bold transition-all disabled:opacity-30 hover:opacity-80"
                style={{ background: "#00d4d0", color: "#050508" }}
                aria-label="Send"
              >
                ↑
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── FAB button ── */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-50 w-13 h-13 flex items-center justify-center transition-all duration-200 shadow-xl"
        style={{
          width: 52, height: 52,
          background:   open ? "#0d0d18" : "#00d4d0",
          border:       "1px solid",
          borderColor:  open ? "#1a1a2e" : "#00d4d0",
          boxShadow:    open ? "none" : "0 0 20px #00d4d040",
        }}
        aria-label="Open InAI Assistant"
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.span key="x"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0,   opacity: 1 }}
              exit={   { rotate: 90,  opacity: 0 }}
              transition={{ duration: 0.14 }}
              className="font-mono text-xl text-text-muted leading-none">×</motion.span>
          ) : (
            <motion.span key="icon"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1,   opacity: 1 }}
              exit={   { scale: 0.6, opacity: 0 }}
              transition={{ duration: 0.14 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
                  stroke="#050508" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="9" cy="10" r="1" fill="#050508" />
                <circle cx="12" cy="10" r="1" fill="#050508" />
                <circle cx="15" cy="10" r="1" fill="#050508" />
              </svg>
            </motion.span>
          )}
        </AnimatePresence>

        {/* Unread badge */}
        {unread > 0 && !open && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 flex items-center justify-center font-mono text-[8px] text-white font-black">
            {unread > 9 ? "9+" : unread}
          </motion.span>
        )}
      </button>
    </>
  );
}
