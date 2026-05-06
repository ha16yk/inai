"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

// Retell SDK — imported dynamically to avoid SSR issues
type RetellWebClientType = {
  startCall: (opts: { accessToken: string }) => Promise<void>;
  stopCall: () => void;
  on: (event: string, cb: (...args: unknown[]) => void) => void;
};

type AgentType = "sales" | "support" | "scheduler";
type MsgRole   = "user" | "ai";
type CallState = "idle" | "connecting" | "active" | "ending" | "error";

interface Msg {
  id: number;
  role: MsgRole;
  text: string;
  ts: string;
}

const AGENTS: Record<AgentType, { name: string; color: string; greeting: string; role: string }> = {
  sales: {
    name:     "InAI Sales Agent",
    color:    "#00d4d0",
    greeting: "Hi! I'm your AI sales assistant. I can qualify leads, answer product questions, and book demos. What brings you here today?",
    role:     "Sales",
  },
  support: {
    name:     "InAI Support Agent",
    color:    "#a855f7",
    greeting: "Hello! I'm your 24/7 support agent. I can troubleshoot issues, check order status, or connect you with the right team. How can I help?",
    role:     "Support",
  },
  scheduler: {
    name:     "InAI Scheduler",
    color:    "#34d399",
    greeting: "Hi there! I handle all scheduling and bookings. I can check availability, book meetings, and send confirmations. What would you like to schedule?",
    role:     "Scheduler",
  },
};

const RESPONSES: Record<AgentType, Array<[RegExp, string]>> = {
  sales: [
    [/price|cost|how much|pricing/i,    "Our plans start from $299/month for Starter, scaling to Enterprise with custom pricing. Want a tailored quote based on your team size?"],
    [/demo|show|see|trial/i,            "Absolutely! I can book you a 30-minute live demo. Our team will walk through the exact features relevant to your business. What's your availability?"],
    [/feature|what can|capability/i,    "Our AI covers CRM automation, sales pipeline management, lead scoring, and predictive analytics. Which aligns with your current challenge?"],
    [/roi|return|benefit|result/i,      "Clients typically see 34% improvement in close rates and 2× faster sales cycles within 90 days. I can pull up a relevant case study."],
    [/hello|hi|hey/i,                   "Great to meet you! Are you looking to improve your sales process, automate follow-ups, or get better pipeline visibility?"],
  ],
  support: [
    [/not work|broken|error|issue|problem/i, "I'm sorry to hear that. Which module are you having issues with, and what error message are you seeing?"],
    [/how to|how do|how can|tutorial/i,      "I can walk you through that step by step. Which feature are you trying to use? I can also send a video guide."],
    [/billing|invoice|charge|payment/i,      "For billing queries I can pull up your account details. Is this about the current invoice, an upgrade, or a payment issue?"],
    [/cancel|refund|stop/i,                  "Before we proceed, can I ask what's not working? Many cancellations get resolved once we address the root issue."],
    [/hello|hi|hey/i,                        "Happy to help! Is this about a technical issue, your account/billing, or a how-to question?"],
  ],
  scheduler: [
    [/book|schedule|appointment|meeting/i, "I have availability: Tuesday 10am, Wednesday 2pm, Thursday 11am. Which works best, and what's your time zone?"],
    [/cancel|reschedule|move/i,            "No problem. I'll cancel your existing booking. Would you like to reschedule or just cancel?"],
    [/remind|reminder/i,                   "I'll set automated reminders — email 24h before and SMS 1h before. Does that work?"],
    [/available|availability|when/i,       "I have openings Monday 9am–12pm, Tuesday 2–5pm, and Friday all day. Any preference?"],
    [/hello|hi|hey/i,                      "I can help with scheduling, rescheduling, or cancellations. What would you like to book?"],
  ],
};

const DEFAULT_RESPONSE: Record<AgentType, string> = {
  sales:     "That's a great point. Could you share your company size and the main challenge you're trying to solve?",
  support:   "I want to make sure I give you the right answer. Could you provide a bit more detail?",
  scheduler: "Sure! Could you share a bit more so I can find the best available slot?",
};

const SUGGESTIONS: Record<AgentType, string[]> = {
  sales:     ["What's the pricing?", "Can I see a demo?", "What's the ROI?"],
  support:   ["Something isn't working", "How do I set up X?", "Billing question"],
  scheduler: ["Book a demo call", "Reschedule my meeting", "What's available?"],
};

let msgId = 0;
function ts() { return new Date().toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }); }
function getReply(agent: AgentType, text: string) {
  for (const [p, r] of RESPONSES[agent]) if (p.test(text)) return r;
  return DEFAULT_RESPONSE[agent];
}

export function VoiceAgentDemo() {
  const [agent, setAgent]       = useState<AgentType>("sales");
  const [messages, setMessages] = useState<Msg[]>([
    { id: msgId++, role: "ai", text: AGENTS.sales.greeting, ts: ts() },
  ]);
  const [input, setInput]   = useState("");
  const [typing, setTyping] = useState(false);
  const [callState, setCallState] = useState<CallState>("idle");
  const [callError, setCallError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>("");
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const [retellAvailable, setRetellAvailable] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"chat" | "voice">("chat");
  const [isGuestCall, setIsGuestCall] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const bottomRef    = useRef<HTMLDivElement>(null);
  const retellRef    = useRef<RetellWebClientType | null>(null);
  const timerRef     = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing]);

  // Lightweight availability check — no real Retell call created
  useEffect(() => {
    fetch("/api/retell/register-call")
      .then((r) => { setRetellAvailable(r.ok); })
      .catch(() => setRetellAvailable(false));
  }, []);

  function switchAgent(a: AgentType) {
    if (a === agent) return;
    if (callState !== "idle") endCall();
    setAgent(a);
    setMessages([{ id: msgId++, role: "ai", text: AGENTS[a].greeting, ts: ts() }]);
    setInput("");
    setTyping(false);
  }

  // ---- Chat mode ----
  function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || typing) return;
    setMessages((p) => [...p, { id: msgId++, role: "user", text: trimmed, ts: ts() }]);
    setInput("");
    setTyping(true);
    setTimeout(() => {
      const reply = getReply(agent, trimmed);
      setMessages((p) => [...p, { id: msgId++, role: "ai", text: reply, ts: ts() }]);
      setTyping(false);
    }, 900 + Math.random() * 700);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
  }

  // ---- Voice mode (Retell) ----
  const endCall = useCallback(() => {
    setCallState("ending");
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    retellRef.current?.stopCall();
    setTimeout(() => { setCallState("idle"); setTranscript(""); setAgentSpeaking(false); setCallSeconds(0); }, 600);
  }, []);

  const startCall = useCallback(async () => {
    setCallState("connecting");
    setCallError(null);
    setTranscript("");
    setCallSeconds(0);
    setIsGuestCall(false);

    // Tear down any previous client instance before starting a new call —
    // a stale client from a failed attempt can re-emit its old "error" event
    // and surface a misleading "Error starting call" message.
    if (retellRef.current) {
      try { retellRef.current.stopCall(); } catch { /* ignore */ }
      retellRef.current = null;
    }

    // Step 1 — Request microphone permission. WebRTC silently fails if mic
    // permission hasn't been granted yet.
    console.log("[retell] Step 1: Requesting microphone…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      console.log("[retell] Step 1: ✓ microphone granted");
    } catch (err) {
      console.error("[retell] Step 1: ✗ microphone denied", err);
      setCallError("Microphone access denied. Please allow microphone in your browser and try again.");
      setCallState("error");
      setTimeout(() => { setCallState("idle"); setCallError(null); }, 5000);
      return;
    }

    // Step 2 — Create the web call server-side and get an access token
    console.log("[retell] Step 2: Creating web call for agentType=", agent);
    let accessToken: string;
    let isGuestCall = false;
    try {
      const res = await fetch("/api/retell/register-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentType: agent }),
      });
      console.log("[retell] Step 3: API response status:", res.status);
      const data = await res.json() as { accessToken?: string; error?: string; isGuestCall?: boolean };
      console.log("[retell] Step 4: got access_token:", !!data.accessToken, "guest:", data.isGuestCall);
      if (!data.accessToken) {
        console.warn("[retell] register-call: no access token returned. error=", data.error);
        setCallError(data.error ?? "Could not get call token");
        setCallState("error");
        setTimeout(() => { setCallState("idle"); setCallError(null); }, 5000);
        return;
      }
      accessToken = data.accessToken;
      isGuestCall = data.isGuestCall ?? false;
    } catch (err) {
      console.error("[retell] Step 2/3: ✗ register-call fetch failed", err);
      setCallError("Could not reach server — check your connection.");
      setCallState("error");
      setTimeout(() => { setCallState("idle"); setCallError(null); }, 5000);
      return;
    }

    setIsGuestCall(isGuestCall);

    // Step 5 — Initialize the Retell SDK and open the LiveKit signaling
    // WebSocket. The SDK resolves startCall() before the WebSocket is
    // actually connected, so we gate on the events to know whether
    // signaling actually established.
    console.log("[retell] Step 5: importing SDK and starting client…");
    const { RetellWebClient } = await import("retell-client-js-sdk");
    const client = new RetellWebClient() as unknown as RetellWebClientType;
    retellRef.current = client;

    await new Promise<void>((resolve) => {
      client.on("call_started", () => {
        console.log("[retell] Step 6: ✓ call started");
        setCallState("active");
        timerRef.current = setInterval(() => setCallSeconds((s) => s + 1), 1000);
        resolve();
      });
      client.on("call_ended", () => {
        console.log("[retell] call ended");
        setCallState("idle");
        setAgentSpeaking(false);
        setCallSeconds(0);
        if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
        resolve();
      });
      client.on("agent_start_talking", () => setAgentSpeaking(true));
      client.on("agent_stop_talking",  () => setAgentSpeaking(false));
      client.on("update", (update: unknown) => {
        const u = update as { transcript?: { role: string; content: string }[] } | undefined;
        if (u?.transcript?.length) {
          const last = u.transcript[u.transcript.length - 1];
          setTranscript(`${last.role === "agent" ? AGENTS[agent].name : "You"}: ${last.content}`);
        }
      });
      client.on("error", (e: unknown) => {
        // SDK emits opaque strings like "Error starting call" or
        // "could not establish signal connection: Failed to fetch".
        // The latter is almost always CSP blocking the LiveKit WebSocket.
        const raw = e instanceof Error ? e.message : String(e ?? "");
        console.error("[retell] Step 6: ✗ SDK error:", raw);
        const lower = raw.toLowerCase();
        let msg: string;
        if (lower.includes("signal") || lower.includes("failed to fetch")) {
          msg = "Voice server unreachable — your network or browser is blocking the connection. Disable ad blockers / VPN and try again.";
        } else if (lower.includes("microphone") || lower.includes("permission")) {
          msg = "Microphone access required. Please allow microphone in your browser.";
        } else {
          msg = raw || "Connection failed — please try again.";
        }
        setCallError(msg);
        setCallState("error");
        setTimeout(() => { setCallState("idle"); setCallError(null); }, 6000);
        resolve();
      });

      // startCall itself can throw synchronously on very old browsers
      client.startCall({ accessToken }).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : "Failed to start call";
        console.error("[retell] Step 5: ✗ startCall threw:", err);
        setCallError(msg);
        setCallState("error");
        setTimeout(() => { setCallState("idle"); setCallError(null); }, 5000);
        resolve();
      });
    });
  }, [agent]);

  // Auto-end guest call at 60 seconds (Retell also enforces this server-side)
  useEffect(() => {
    if (isGuestCall && callSeconds >= 60 && callState === "active") {
      endCall();
    }
  }, [isGuestCall, callSeconds, callState, endCall]);

  const agentInfo = AGENTS[agent];

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ height: 520 }}>

      {/* Agent selector */}
      <div className="flex border-b border-bg-border">
        {(Object.keys(AGENTS) as AgentType[]).map((a) => (
          <button
            key={a}
            onClick={() => switchAgent(a)}
            className={`flex-1 py-2.5 font-mono text-[9px] tracking-widest uppercase transition-colors border-r border-bg-border last:border-r-0 ${
              agent === a ? "bg-bg-surface" : "text-text-muted hover:text-text-secondary"
            }`}
            style={agent === a ? { color: AGENTS[a].color } : {}}
          >
            {AGENTS[a].role}
          </button>
        ))}
      </div>

      {/* Agent header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-bg-border bg-bg-surface">
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-sm flex items-center justify-center font-mono text-xs font-black"
            style={{ background: `${agentInfo.color}20`, color: agentInfo.color, border: `1px solid ${agentInfo.color}40` }}
          >
            AI
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] text-text-primary tracking-widest">{agentInfo.name}</span>
            <span className="flex items-center gap-1.5">
              {callState === "active" ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                  <span className="font-mono text-[9px] text-red-400 tracking-widest">LIVE CALL</span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="font-mono text-[9px] text-emerald-400 tracking-widest">Online</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Mode toggle */}
        <div className="flex border border-bg-border">
          <button
            onClick={() => setMode("chat")}
            className={`px-3 py-1.5 font-mono text-[8px] tracking-widest uppercase transition-colors ${
              mode === "chat" ? "bg-bg-base text-text-primary" : "text-text-muted hover:text-text-secondary"
            }`}
          >
            Chat
          </button>
          <button
            onClick={() => setMode("voice")}
            className={`px-3 py-1.5 font-mono text-[8px] tracking-widest uppercase transition-colors border-l border-bg-border ${
              mode === "voice" ? "bg-bg-base text-text-primary" : "text-text-muted hover:text-text-secondary"
            }`}
            style={mode === "voice" ? { color: agentInfo.color } : {}}
          >
            Voice
          </button>
        </div>
      </div>

      {/* === CHAT MODE === */}
      {mode === "chat" && (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[80%] flex flex-col gap-1 ${m.role === "user" ? "items-end" : "items-start"}`}>
                    <div
                      className="px-3 py-2.5 font-body text-xs leading-relaxed"
                      style={
                        m.role === "ai"
                          ? { background: "#0f0f1a", border: `1px solid ${agentInfo.color}30`, color: "#c8d4e0" }
                          : { background: `${agentInfo.color}18`, border: `1px solid ${agentInfo.color}40`, color: "#e2e8f0" }
                      }
                    >
                      {m.role === "ai" && (
                        <span className="font-mono text-[8px] tracking-widest uppercase block mb-1" style={{ color: agentInfo.color }}>
                          {agentInfo.name}
                        </span>
                      )}
                      {m.text}
                    </div>
                    <span className="font-mono text-[8px] text-text-muted">{m.ts}</span>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {typing && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex">
                <div className="px-3 py-2.5" style={{ background: "#0f0f1a", border: `1px solid ${agentInfo.color}30` }}>
                  <div className="flex gap-1 items-center">
                    {[0, 1, 2].map((i) => (
                      <motion.div
                        key={i}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: agentInfo.color }}
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{ duration: 0.8, delay: i * 0.2, repeat: Infinity }}
                      />
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Suggestions */}
          <div className="px-4 py-2 flex gap-2 border-t border-bg-border/40 overflow-x-auto">
            {SUGGESTIONS[agent].map((s) => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                disabled={typing}
                className="shrink-0 font-mono text-[9px] px-2.5 py-1 border transition-colors tracking-widest disabled:opacity-40"
                style={{ borderColor: `${agentInfo.color}40`, color: agentInfo.color }}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Input */}
          <div className="flex gap-0 border-t border-bg-border">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Type a message..."
              disabled={typing}
              className="flex-1 bg-bg-surface px-4 py-3 font-body text-sm text-text-primary placeholder:text-text-muted outline-none disabled:opacity-60"
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || typing}
              className="px-5 py-3 font-mono text-[9px] tracking-widest uppercase transition-colors disabled:opacity-40"
              style={{ background: agentInfo.color, color: "#050508" }}
            >
              Send
            </button>
          </div>
        </>
      )}

      {/* === VOICE MODE === */}
      {mode === "voice" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-8 px-6 py-8">

          {/* Visualizer ring */}
          <div className="relative flex items-center justify-center">
            {/* Outer pulse rings when active */}
            {callState === "active" && (
              <>
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="absolute rounded-full border"
                    style={{
                      width:  80 + i * 28,
                      height: 80 + i * 28,
                      borderColor: `${agentInfo.color}${Math.round((0.3 - i * 0.08) * 255).toString(16).padStart(2, "0")}`,
                      animation: `voiceRing 1.8s ease-out ${i * 0.35}s infinite`,
                    }}
                  />
                ))}
              </>
            )}

            {/* Center mic button */}
            <button
              onClick={callState === "idle" || callState === "error" ? startCall : endCall}
              disabled={callState === "connecting" || callState === "ending"}
              className="relative z-10 w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 disabled:opacity-60"
              style={{
                background: callState === "active"
                  ? `${agentInfo.color}20`
                  : callState === "error"
                  ? "#ef444420"
                  : "#0f0f1a",
                border: `2px solid ${callState === "active" ? agentInfo.color : callState === "error" ? "#ef4444" : "#1f2937"}`,
                boxShadow: callState === "active" ? `0 0 24px ${agentInfo.color}40` : "none",
              }}
            >
              {callState === "connecting" || callState === "ending" ? (
                <div
                  className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin"
                  style={{ borderColor: `${agentInfo.color}80`, borderTopColor: "transparent" }}
                />
              ) : callState === "active" ? (
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <rect x="6" y="4" width="4" height="16" rx="1" fill={agentInfo.color} />
                  <rect x="14" y="4" width="4" height="16" rx="1" fill={agentInfo.color} />
                </svg>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <rect x="9" y="2" width="6" height="12" rx="3" stroke={callState === "error" ? "#ef4444" : agentInfo.color} strokeWidth="2" />
                  <path d="M5 10a7 7 0 0 0 14 0" stroke={callState === "error" ? "#ef4444" : agentInfo.color} strokeWidth="2" strokeLinecap="round" />
                  <line x1="12" y1="17" x2="12" y2="21" stroke={callState === "error" ? "#ef4444" : agentInfo.color} strokeWidth="2" strokeLinecap="round" />
                  <line x1="9" y1="21" x2="15" y2="21" stroke={callState === "error" ? "#ef4444" : agentInfo.color} strokeWidth="2" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </div>

          {/* Status */}
          <div className="flex flex-col items-center gap-2">
            <span
              className={`font-mono text-[11px] tracking-widest text-center max-w-xs ${callState !== "error" || !callError ? "uppercase" : ""}`}
              style={{ color: callState === "active" ? agentInfo.color : callState === "error" ? "#ef4444" : "#6b7280" }}
            >
              {callState === "idle"       && "Click mic to start voice call"}
              {callState === "connecting" && "Connecting to agent..."}
              {callState === "active"     && (agentSpeaking ? `${agentInfo.name} is speaking...` : "Listening...")}
              {callState === "ending"     && "Ending call..."}
              {callState === "error"      && (
                retellAvailable === false
                  ? "Voice not configured — add RETELL_API_KEY"
                  : callError ?? "Connection failed — please try again"
              )}
            </span>

            {/* Guest countdown timer */}
            {isGuestCall && callState === "active" && (
              <div className="flex flex-col items-center gap-1">
                <span
                  className="font-mono text-[13px] font-black tracking-widest tabular-nums"
                  style={{ color: callSeconds >= 45 ? "#ef4444" : "#6b7280" }}
                >
                  {String(Math.floor((60 - callSeconds) / 60)).padStart(2, "0")}:
                  {String((60 - callSeconds) % 60).padStart(2, "0")}
                </span>
                <span className="font-mono text-[8px] text-text-muted tracking-widest">
                  {callSeconds < 60
                    ? "FREE TRIAL — SIGN IN FOR UNLIMITED"
                    : "TIME LIMIT REACHED"}
                </span>
              </div>
            )}

            {transcript && callState === "active" && (
              <div
                className="max-w-xs text-center px-4 py-2 border font-body text-xs text-text-secondary leading-relaxed"
                style={{ borderColor: `${agentInfo.color}30`, background: `${agentInfo.color}08` }}
              >
                <span className="font-mono text-[8px] block mb-1" style={{ color: agentInfo.color }}>TRANSCRIPT</span>
                {transcript}
              </div>
            )}

            {retellAvailable === false && callState === "idle" && (
              <div className="flex flex-col items-center gap-1.5 mt-2">
                <span className="font-mono text-[8px] text-text-muted tracking-widest text-center max-w-xs">
                  Add RETELL_API_KEY + RETELL_AGENT_ID to .env.local to enable live voice
                </span>
                <button
                  onClick={() => setMode("chat")}
                  className="font-mono text-[9px] tracking-widest uppercase transition-colors"
                  style={{ color: agentInfo.color }}
                >
                  Use chat mode instead →
                </button>
              </div>
            )}
          </div>

          {/* Agent speaking waveform */}
          {callState === "active" && agentSpeaking && (
            <div className="flex items-end gap-px h-8">
              {Array.from({ length: 20 }).map((_, i) => (
                <div
                  key={i}
                  className="w-1.5 rounded-t"
                  style={{
                    background: agentInfo.color,
                    height: `${6 + Math.random() * 22}px`,
                    opacity: 0.7,
                    animation: `waveBar 0.${3 + (i % 5)}s ease-in-out ${(i * 0.05).toFixed(2)}s infinite alternate`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <style>{`
        @keyframes voiceRing {
          0%   { opacity: 0.8; transform: scale(1); }
          100% { opacity: 0;   transform: scale(1.4); }
        }
        @keyframes waveBar {
          from { transform: scaleY(0.3); }
          to   { transform: scaleY(1); }
        }
      `}</style>
    </div>
  );
}
