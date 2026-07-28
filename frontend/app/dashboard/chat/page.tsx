"use client";
import { createClient } from "@/lib/supabase/client";

import { useEffect, useRef, useState, useCallback } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import Image from "next/image";

interface Message {
  id: string;
  content: string | null;
  role: "client" | "agent" | "developer";
  media_url: string | null;
  media_type: "image" | "file" | "video" | null;
  read_at: string | null;
  created_at: string;
}

interface Developer {
  id: string;
  full_name: string | null;
  email?: string;
}

function getSupabase() {
  return createClient();
}

function timeStr(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

function MediaPreview({ url, type, name }: { url: string; type: string; name?: string }) {
  const t = useT();
  if (type === "image") {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1">
        <Image src={url} alt="shared image" width={220} height={160} className="rounded-sm object-cover max-h-40 w-auto" unoptimized />
      </a>
    );
  }
  if (type === "video") {
    return (
      <video src={url} controls className="mt-1 max-w-[220px] rounded-sm" />
    );
  }
  return (
    <a
      href={url} target="_blank" rel="noopener noreferrer"
      className="mt-1 flex items-center gap-2 border border-current/20 px-3 py-2 rounded-sm hover:opacity-80 transition-opacity"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M2 2h7l3 3v7H2V2z" strokeLinejoin="round" />
        <path d="M9 2v3h3" strokeLinejoin="round" />
      </svg>
      <span className="font-mono text-[10px] truncate max-w-[160px]">{name ?? t("dashboard.chatPage.downloadFile")}</span>
    </a>
  );
}

export default function ChatPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const { user } = useAuth();
  const t = useT();
  const [messages,   setMessages]   = useState<Message[]>([]);
  const [input,      setInput]      = useState("");
  const [sending,    setSending]    = useState(false);
  const [developer,  setDeveloper]  = useState<Developer | null>(null);
  const [devOnline,  setDevOnline]  = useState(false);
  const [devTyping,  setDevTyping]  = useState(false);
  const [uploading,  setUploading]  = useState(false);
  const typingTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bottomRef    = useRef<HTMLDivElement>(null);
  const fileRef      = useRef<HTMLInputElement>(null);
  const channelRef   = useRef<ReturnType<typeof getSupabase>["channel"] | null>(null);
  const presenceRef  = useRef<ReturnType<typeof getSupabase>["channel"] | null>(null);

  // ── Load developer info (via API to bypass profile RLS) ─────────────────────
  useEffect(() => {
    fetch("/api/dashboard/developer")
      .then(r => r.json())
      .then((dev: Developer | null) => { if (dev?.id) setDeveloper(dev); })
      .catch(() => {});
  }, []);

  // ── Load message history + poll every 3 s ───────────────────────────────────
  const syncMessages = useCallback(() => {
    fetch("/api/dashboard/chat")
      .then(r => r.json())
      .then((data: Message[]) => {
        if (!Array.isArray(data)) return;
        setMessages(prev => {
          const pending = prev.filter(m => m.id.startsWith("opt-"));
          return [...data, ...pending];
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    syncMessages();
  }, [syncMessages]);

  // ── Realtime: new messages ───────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    const supabase = getSupabase();

    const channel = supabase
      .channel(`chat:${user.id}`)
      .on(
        "postgres_changes" as const,
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `client_id=eq.${user.id}`,
        },
        () => { syncMessages(); },
      )
      // Typing indicator from developer (broadcast, no DB write)
      .on("broadcast", { event: "typing" }, (payload: { payload?: { typing?: boolean } }) => {
        setDevTyping(!!payload.payload?.typing);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        if (payload.payload?.typing) {
          typingTimer.current = setTimeout(() => setDevTyping(false), 4000);
        }
      })
      .subscribe();

    channelRef.current = channel as unknown as ReturnType<typeof getSupabase>["channel"];

    return () => { void supabase.removeChannel(channel); };
  }, [user]);

  // ── Presence: developer online status ────────────────────────────────────────
  useEffect(() => {
    if (!user || !developer) return;
    const supabase = getSupabase();

    const presenceChannel = supabase
      .channel(`presence:chat:${user.id}`)
      .on("presence", { event: "sync" }, () => {
        const state = presenceChannel.presenceState<{ user_id: string }>();
        const online = Object.values(state).flat().some((p) => p.user_id === developer.id);
        setDevOnline(online);
      })
      .on("presence", { event: "join" }, ({ newPresences }: { newPresences: { user_id: string }[] }) => {
        if (newPresences.some((p) => p.user_id === developer.id)) setDevOnline(true);
      })
      .on("presence", { event: "leave" }, ({ leftPresences }: { leftPresences: { user_id: string }[] }) => {
        if (leftPresences.some((p) => p.user_id === developer.id)) setDevOnline(false);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          // Track client presence so developer can see them online
          await presenceChannel.track({ user_id: user.id, role: "client" });
        }
      });

    presenceRef.current = presenceChannel as unknown as ReturnType<typeof getSupabase>["channel"];

    return () => { void supabase.removeChannel(presenceChannel); };
  }, [user, developer]);

  // ── Auto-scroll ──────────────────────────────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, devTyping]);

  // ── Mark developer messages as read ─────────────────────────────────────────
  useEffect(() => {
    if (!user || messages.length === 0) return;
    const unread = messages.filter((m) => m.role === "developer" && !m.read_at);
    if (unread.length === 0) return;
    const supabase = getSupabase();
    const ids = unread.map((m) => m.id);
    void supabase
      .from("support_messages")
      .update({ read_at: new Date().toISOString() })
      .in("id", ids);
    setMessages((prev) =>
      prev.map((m) => ids.includes(m.id) ? { ...m, read_at: new Date().toISOString() } : m),
    );
  }, [user, messages]);

  // ── Broadcast "typing" while user types ─────────────────────────────────────
  const broadcastTyping = useCallback(() => {
    // Client broadcasts own typing to developer via the same channel
    if (!channelRef.current) return;
    void (channelRef.current as unknown as { send: (msg: object) => void }).send({
      type: "broadcast",
      event: "client_typing",
      payload: { typing: true },
    });
  }, []);

  // ── Send text message ────────────────────────────────────────────────────────
  async function send() {
    if (!input.trim() || sending) return;
    const text = input.trim();
    setInput("");
    setSending(true);

    const optimistic: Message = {
      id: `opt-${Date.now()}`,
      role: "client",
      content: text,
      media_url: null,
      media_type: null,
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    const r = await fetch("/api/dashboard/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text }),
    });
    if (r.ok) {
      const data = await r.json() as Message;
      setMessages((prev) => prev.map((m) => m.id === optimistic.id ? data : m));
    } else {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    }
    setSending(false);
  }

  // ── Upload + send media ──────────────────────────────────────────────────────
  async function uploadMedia(file: File) {
    setUploading(true);

    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/chat/upload", { method: "POST", body: form });
    if (!res.ok) { setUploading(false); return; }

    // `url` is a short-lived preview for the optimistic bubble; `path` is what
    // gets persisted. Posting the URL is what made attachments expire.
    const { url, path, media_type } = await res.json() as { url: string; path: string; media_type: string };

    const optimistic: Message = {
      id: `opt-media-${Date.now()}`,
      role: "client",
      content: null,
      media_url: url,
      media_type: media_type as Message["media_type"],
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    const r = await fetch("/api/dashboard/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_path: path, media_type }),
    });
    if (r.ok) {
      const data = await r.json() as Message;
      setMessages((prev) => prev.map((m) => m.id === optimistic.id ? data : m));
    } else {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    }
    setUploading(false);
  }

  if (!mounted) return null;

  return (
    <div className="flex flex-col h-[calc(100dvh-3.5rem)] md:h-screen">
      {/* Header */}
      <div className="h-16 flex items-center pl-16 md:pl-6 pr-4 md:pr-6 border-b border-bg-border shrink-0 gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {/* Developer avatar */}
          <div className="relative shrink-0">
            <div className="size-9 rounded-full bg-cyan-primary/10 border border-cyan-primary/30 flex items-center justify-center font-mono text-xs text-cyan-primary font-bold">
              {developer?.full_name?.[0] ?? "D"}
            </div>
            <span className={`absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-bg-base ${devOnline ? "bg-green-400" : "bg-gray-500"}`} />
          </div>
          <div className="min-w-0">
            <div className="font-body text-sm font-semibold text-text-primary truncate">
              {developer?.full_name ?? "Your Developer"}
            </div>
            <div className={`font-mono text-[9px] tracking-widest ${devOnline ? "text-green-400" : "text-text-muted"}`}>
              {devTyping ? t("dashboard.chatPage.typing") : devOnline ? t("dashboard.chatPage.online") : t("dashboard.chatPage.offline")}
            </div>
          </div>
        </div>
        <BracketLabel variant="cyan" className="hidden sm:inline-flex">{t("dashboard.chatPage.badge")}</BracketLabel>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 flex flex-col gap-3">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-center py-16">
            <div className="size-14 rounded-full bg-cyan-primary/10 border border-cyan-primary/30 flex items-center justify-center">
              <span className="text-cyan-primary text-xl">◑</span>
            </div>
            <p className="font-body text-sm text-text-secondary max-w-xs">
              {developer
                ? `${t("dashboard.chatPage.chatWith")} ${developer.full_name ?? t("dashboard.chatPage.yourDeveloper")}${t("dashboard.chatPage.chatWithPost")}`
                : t("dashboard.chatPage.noDeveloper")}
            </p>
          </div>
        )}

        {messages.map((m) => {
          const isClient = m.role === "client";
          return (
            <div key={m.id} className={`flex ${isClient ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] sm:max-w-sm flex flex-col gap-1 ${isClient ? "items-end" : "items-start"}`}>
                <div
                  className={`px-4 py-2.5 font-body text-sm leading-relaxed ${
                    isClient
                      ? "bg-cyan-primary text-bg-base rounded-tl-lg rounded-tr-sm rounded-bl-lg"
                      : "bg-bg-card border border-bg-border text-text-primary rounded-tr-lg rounded-tl-sm rounded-br-lg"
                  }`}
                >
                  {m.content && <span>{m.content}</span>}
                  {m.media_url && m.media_type && (
                    <MediaPreview url={m.media_url} type={m.media_type} />
                  )}
                </div>
                <div className="flex items-center gap-1.5 px-1">
                  <span className="font-mono text-[9px] text-text-muted">{timeStr(m.created_at)}</span>
                  {isClient && (
                    <span className={`font-mono text-[9px] ${m.read_at ? "text-cyan-primary" : "text-text-muted"}`}>
                      {m.read_at ? "✓✓" : "✓"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Typing indicator */}
        {devTyping && (
          <div className="flex justify-start">
            <div className="bg-bg-card border border-bg-border px-4 py-3 rounded-tr-lg rounded-tl-sm rounded-br-lg flex items-center gap-1">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="size-1.5 rounded-full bg-text-muted animate-bounce"
                  style={{ animationDelay: `${i * 150}ms` }}
                />
              ))}
            </div>
          </div>
        )}

        {uploading && (
          <div className="flex justify-end">
            <div className="bg-cyan-primary/20 border border-cyan-primary/30 px-4 py-2.5 font-mono text-[10px] text-cyan-primary animate-pulse">
              {t("dashboard.chatPage.uploading")}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-bg-border px-3 md:px-6 py-3 flex items-center gap-2 md:gap-3 shrink-0">
        {/* File attach */}
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept="image/*,video/mp4,.pdf,.doc,.docx,.txt"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadMedia(file);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-text-muted hover:text-text-primary transition-colors disabled:opacity-40"
          title={t("dashboard.chatPage.attachFile")}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M15 8.5L8 15.5a4.5 4.5 0 01-6.36-6.36L8.5 2.3a3 3 0 014.24 4.24L6.22 13.06a1.5 1.5 0 01-2.12-2.12L10 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <input
          value={input}
          onChange={(e) => { setInput(e.target.value); broadcastTyping(); }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder={developer ? `${t("dashboard.chatPage.messagePre")} ${developer.full_name ?? t("dashboard.chatPage.yourDeveloper")}...` : t("dashboard.chatPage.sendPlaceholder")}
          className="flex-1 min-w-0 bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors duration-200"
        />
        <button
          onClick={() => void send()}
          disabled={sending || !input.trim()}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-cyan-primary text-bg-base hover:bg-cyan-primary/90 transition-colors disabled:opacity-40"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M14 8L2 2l3 6-3 6 12-6z" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
