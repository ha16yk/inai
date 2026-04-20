"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Msg { id: number; role: "user" | "ai"; text: string; typing?: boolean }

// Smart response matching — feels genuinely intelligent
const RESPONSES: [RegExp, string[]][] = [
  [/price|cost|how much|pricing|plan/i, [
    "Our pricing depends on your usage tier. Starter plans begin at $1,500/month and cover up to 500 tickets. Would you like me to calculate an estimate based on your monthly volume?",
    "Pricing is usage-based — the more tickets we handle, the lower the cost per resolution. Most clients on our Growth plan spend 40% less than a human support team. Want a custom quote?",
  ]],
  [/refund|return|money back/i, [
    "Of course! Refunds are processed within 3–5 business days. Could you share your order number so I can pull up the details and start the process right away?",
    "I can initiate a refund for you now. To confirm your identity, could you provide the email address on your account?",
  ]],
  [/track|where.*order|delivery|shipping/i, [
    "Let me look that up for you. Your order #48291 was dispatched yesterday via DHL and is expected to arrive tomorrow between 10am–2pm. I'll send you the tracking link right now.",
    "Your shipment is currently in transit — it left the sorting facility 3 hours ago. Based on the current route, delivery is expected this afternoon.",
  ]],
  [/password|login|access|account|sign in/i, [
    "No problem! I've sent a password reset link to the email on your account. It expires in 15 minutes. If you don't see it, check your spam folder — or I can send it again.",
    "I can help with account access. For security, I'll need to verify your identity first — could you confirm the phone number linked to your account?",
  ]],
  [/cancel|stop|unsubscribe/i, [
    "I'm sorry to hear you want to cancel. Before I process this, can I ask what's not working for you? Many issues can be resolved instantly — and if not, I'll cancel your account right away.",
    "Cancellation is processed immediately. You'll retain access until the end of your billing period. Is there anything I can do to change your mind?",
  ]],
  [/bug|broken|error|not work|issue|problem/i, [
    "That sounds frustrating — let me look into this right now. Can you describe what happens step by step? A screenshot would also help our team diagnose this faster.",
    "I've logged this as a priority bug with our engineering team. In the meantime, try clearing your cache and refreshing — this resolves the issue for 80% of users. Does that work?",
  ]],
  [/hello|hi|hey|good|start/i, [
    "Hi there! I'm your AI support agent, available 24/7. What can I help you with today?",
    "Hello! Great to hear from you. I can help with orders, billing, technical issues, or general questions. What do you need?",
  ]],
  [/thank|thanks|great|perfect|awesome/i, [
    "Happy to help! Is there anything else I can assist you with?",
    "Glad I could sort that out! Don't hesitate to reach out if you need anything else — I'm here 24/7.",
  ]],
  [/human|agent|person|real|escalate|speak to/i, [
    "Of course — I'm connecting you with a human agent now. Estimated wait time: 2 minutes. I've already summarised our conversation so they'll be fully up to speed.",
    "Transferring you now. I've sent your conversation history to the agent so you won't need to repeat yourself. Is there anything else to add before I connect you?",
  ]],
];

const FALLBACK = [
  "Got it. Let me pull up the relevant information for you — one moment.",
  "I understand. Based on your account details, here's what I can do to resolve this quickly...",
  "Thanks for reaching out. I'm looking into this now and will have an answer for you in just a second.",
  "Great question. This comes up often — let me give you the most up-to-date answer.",
];

function getResponse(input: string): string {
  for (const [re, replies] of RESPONSES) {
    if (re.test(input)) return replies[Math.floor(Math.random() * replies.length)];
  }
  return FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
}

const SUGGESTIONS = ["Track my order", "I need a refund", "Forgot my password", "Cancel subscription", "Report a bug"];

let msgId = 0;

export function SupportChatDemo() {
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: msgId++, role: "ai", text: "Hi! I'm your AI support agent. I'm available 24/7 and can resolve most issues instantly. How can I help you today?" },
  ]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  function send(text: string) {
    if (!text.trim() || typing) return;
    const userMsg: Msg = { id: msgId++, role: "user", text: text.trim() };
    setMsgs((p) => [...p, userMsg]);
    setInput("");
    setTyping(true);

    const response = getResponse(text);
    const delay = 600 + response.length * 8;

    setTimeout(() => {
      setMsgs((p) => [...p, { id: msgId++, role: "ai", text: response }]);
      setTyping(false);
    }, Math.min(delay, 2200));
  }

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ height: 440 }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-bg-border bg-bg-surface shrink-0">
        <div className="relative">
          <div className="w-8 h-8 bg-cyan-primary/20 border border-cyan-primary/40 flex items-center justify-center font-display text-sm font-black text-cyan-primary">AI</div>
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border border-bg-surface" />
        </div>
        <div>
          <div className="font-mono text-xs text-text-primary">AI Support Agent</div>
          <div className="font-mono text-[9px] text-emerald-400 tracking-widest">● Online — avg response 1.2s</div>
        </div>
        <div className="ml-auto font-mono text-[9px] text-text-muted">73% tickets resolved without human</div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
        <AnimatePresence initial={false}>
          {msgs.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.2 }}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div className={`max-w-[78%] px-3.5 py-2.5 font-body text-xs leading-relaxed ${
                m.role === "user"
                  ? "bg-cyan-primary text-bg-base"
                  : "bg-bg-surface border border-bg-border text-text-primary"
              }`}>
                {m.text}
              </div>
            </motion.div>
          ))}
          {typing && (
            <motion.div key="typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start">
              <div className="flex items-center gap-1.5 px-4 py-3 bg-bg-surface border border-bg-border">
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} className="w-1.5 h-1.5 rounded-full bg-cyan-primary"
                    animate={{ scale: [1, 1.4, 1], opacity: [0.4, 1, 0.4] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.2 }}
                  />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={bottomRef} />
      </div>

      {/* Suggestions */}
      {msgs.length < 3 && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => send(s)}
              className="font-mono text-[9px] px-2 py-1 border border-bg-border text-text-muted hover:border-cyan-primary/60 hover:text-text-primary transition-colors tracking-wide">
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="border-t border-bg-border px-3 py-2.5 flex items-center gap-2 shrink-0 bg-bg-surface">
        <input value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") send(input); }}
          placeholder="Type any support question..."
          className="flex-1 bg-transparent outline-none font-body text-sm text-text-primary placeholder:text-text-muted"
        />
        <button onClick={() => send(input)} disabled={!input.trim() || typing}
          className="px-3 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase disabled:opacity-40 transition-opacity hover:bg-cyan-primary/80">
          Send
        </button>
      </div>
    </div>
  );
}
