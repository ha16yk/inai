"use client";

import { use, useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import { createBrowserClient } from "@supabase/ssr";

interface Message {
  id: string;
  content: string | null;
  role: "client" | "agent" | "developer";
  media_url: string | null;
  media_type: "image" | "file" | "video" | null;
  read_at: string | null;
  created_at: string;
}

interface ClientProfile {
  id: string;
  full_name: string | null;
  email?: string;
  company_name: string | null;
}

function getSupabase() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

function timeStr(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

function MediaPreview({ url, type, name, downloadLabel }: { url: string; type: string; name?: string; downloadLabel: string }) {
  if (type === "image") {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1">
        <Image src={url} alt="shared image" width={220} height={160} className="rounded-sm object-cover max-h-40 w-auto" unoptimized />
      </a>
    );
  }
  if (type === "video") {
    return <video src={url} controls className="mt-1 max-w-[220px] rounded-sm" />;
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="mt-1 flex items-center gap-2 border border-current/20 px-3 py-2 rounded-sm hover:opacity-80"
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M2 2h7l3 3v7H2V2z" strokeLinejoin="round" />
        <path d="M9 2v3h3" strokeLinejoin="round" />
      </svg>
      <span className="font-mono text-[10px] truncate max-w-[160px]">{name ?? downloadLabel}</span>
    </a>
  );
}

export default function DeveloperChatPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = use(params);
  const { user } = useAuth();
  const t = useT();
  const router = useRouter();

  const [messages,   setMessages]   = useState<Message[]>([]);
  const [client,     setClient]     = useState<ClientProfile | null>(null);
  const [input,      setInput]      = useState("");
  const [sending,    setSending]    = useState(false);
  const [uploading,  setUploading]  = useState(false);
  const [clientOnline, setClientOnline] = useState(false);
  const [clientTyping, setClientTyping] = useState(false);

  const bottomRef   = useRef<HTMLDivElement>(null);
  const fileRef     = useRef<HTMLInputElement>(null);
  const channelRef  = useRef<ReturnType<typeof getSupabase>["channel"] | null>(null);
  const presenceRef = useRef<ReturnType<typeof getSupabase>["channel"] | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Load client info (via API to bypass RLS) ────────────────────────────────
  useEffect(() => {
    if (!clientId) return;
    fetch(`/api/developer/clients`)
      .then(r => r.json())
      .then((clients: ClientProfile[]) => {
        if (!Array.isArray(clients)) return;
        const found = clients.find(c => c.id === clientId);
        if (found) setClient(found);
      })
      .catch(() => {});
  }, [clientId]);

  // ── Load messages + poll every 3 s ──────────────────────────────────────────
  const syncMessages = useCallback(() => {
    if (!clientId) return;
    fetch(`/api/developer/chat?clientId=${clientId}`)
      .then(r => r.json())
      .then((data: Message[]) => {
        if (!Array.isArray(data)) return;
        setMessages(prev => {
          const pending = prev.filter(m => m.id.startsWith("opt-"));
          return [...data, ...pending];
        });
      })
      .catch(() => {});
  }, [clientId]);

  useEffect(() => {
    syncMessages();
  }, [syncMessages]);

  // ── Realtime messages + client typing ────────────────────────────────────────
  useEffect(() => {
    if (!clientId) return;
    const supabase = getSupabase();

    const channel = supabase
      .channel(`chat:${clientId}`)
      .on(
        "postgres_changes" as const,
        { event: "INSERT", schema: "public", table: "support_messages", filter: `client_id=eq.${clientId}` },
        () => { syncMessages(); },
      )
      .on("broadcast", { event: "client_typing" }, (payload: { payload?: { typing?: boolean } }) => {
        setClientTyping(!!payload.payload?.typing);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        if (payload.payload?.typing) {
          typingTimer.current = setTimeout(() => setClientTyping(false), 4000);
        }
      })
      .subscribe();

    channelRef.current = channel as unknown as ReturnType<typeof getSupabase>["channel"];
    return () => { void supabase.removeChannel(channel); };
  }, [clientId]);

  // ── Presence: client online? ─────────────────────────────────────────────────
  useEffect(() => {
    if (!clientId || !user) return;
    const supabase = getSupabase();

    const presenceChannel = supabase
      .channel(`presence:chat:${clientId}`)
      .on("presence", { event: "sync" }, () => {
        const state = presenceChannel.presenceState<{ user_id: string }>();
        setClientOnline(Object.values(state).flat().some((p) => p.user_id === clientId));
      })
      .on("presence", { event: "join" }, ({ newPresences }: { newPresences: { user_id: string }[] }) => {
        if (newPresences.some((p) => p.user_id === clientId)) setClientOnline(true);
      })
      .on("presence", { event: "leave" }, ({ leftPresences }: { leftPresences: { user_id: string }[] }) => {
        if (leftPresences.some((p) => p.user_id === clientId)) setClientOnline(false);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await presenceChannel.track({ user_id: user.id, role: "developer" });
        }
      });

    presenceRef.current = presenceChannel as unknown as ReturnType<typeof getSupabase>["channel"];
    return () => { void supabase.removeChannel(presenceChannel); };
  }, [clientId, user]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, clientTyping]);

  // ── Broadcast typing ─────────────────────────────────────────────────────────
  const broadcastTyping = useCallback(() => {
    if (!channelRef.current) return;
    void (channelRef.current as unknown as { send: (msg: object) => void }).send({
      type: "broadcast",
      event: "typing",
      payload: { typing: true },
    });
  }, []);

  // ── Send text ────────────────────────────────────────────────────────────────
  async function send() {
    if (!input.trim() || sending || !clientId) return;
    const text = input.trim();
    setInput("");
    setSending(true);

    const optimistic: Message = {
      id: `opt-${Date.now()}`,
      role: "developer",
      content: text,
      media_url: null,
      media_type: null,
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    const r = await fetch("/api/developer/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, content: text }),
    });
    if (r.ok) {
      const data = await r.json() as Message;
      setMessages((prev) => prev.map((m) => m.id === optimistic.id ? data : m));
    } else {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    }
    setSending(false);
  }

  // ── Upload media ─────────────────────────────────────────────────────────────
  async function uploadMedia(file: File) {
    if (!user || !clientId) return;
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
      role: "developer",
      content: null,
      media_url: url,
      media_type: media_type as Message["media_type"],
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    const r = await fetch("/api/developer/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, media_path: path, media_type }),
    });
    if (r.ok) {
      const data = await r.json() as Message;
      setMessages((prev) => prev.map((m) => m.id === optimistic.id ? data : m));
    } else {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
    }
    setUploading(false);
  }

  return (
    <div className="flex flex-col w-full h-screen">
      {/* Header */}
      <div className="h-16 flex items-center px-6 border-b border-bg-border shrink-0 gap-4">
        <button
          onClick={() => router.push("/developer")}
          className="p-1 text-text-muted hover:text-text-primary transition-colors"
          aria-label="Back"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M11 4L6 9l5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <div className="relative shrink-0">
          <div className="size-9 rounded-full bg-bg-card border border-bg-border flex items-center justify-center font-mono text-sm font-bold text-text-primary">
            {(client?.full_name ?? client?.email ?? "C")[0].toUpperCase()}
          </div>
          <span className={`absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-bg-base ${clientOnline ? "bg-green-400" : "bg-gray-500"}`} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="font-body text-sm font-semibold text-text-primary">
            {client?.full_name ?? client?.email ?? "Loading..."}
          </div>
          <div className={`font-mono text-[9px] tracking-widest ${clientOnline ? "text-green-400" : "text-text-muted"}`}>
            {clientTyping ? t("developer.clientChat.typing") : clientOnline ? t("developer.clientChat.online") : t("developer.clientChat.offline")}
            {client?.company_name && !clientOnline && !clientTyping
              ? ` · ${client.company_name}`
              : ""}
          </div>
        </div>

        <Link
          href="/developer"
          className="font-mono text-[9px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors hidden sm:block"
        >
          {t("developer.clientChat.allClients")}
        </Link>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-3">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-center py-16">
            <p className="font-mono text-[10px] text-text-muted">
              {t("developer.clientChat.noMessages")} {client?.full_name ?? t("developer.clientChat.yourClient")}.
            </p>
          </div>
        )}

        {messages.map((m) => {
          const isDev = m.role === "developer";
          return (
            <div key={m.id} className={`flex ${isDev ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-sm flex flex-col gap-1 ${isDev ? "items-end" : "items-start"}`}>
                <div
                  className={`px-4 py-2.5 font-body text-sm leading-relaxed ${
                    isDev
                      ? "bg-cyan-primary text-bg-base rounded-tl-lg rounded-tr-sm rounded-bl-lg"
                      : "bg-bg-card border border-bg-border text-text-primary rounded-tr-lg rounded-tl-sm rounded-br-lg"
                  }`}
                >
                  {m.content && <span>{m.content}</span>}
                  {m.media_url && m.media_type && (
                    <MediaPreview url={m.media_url} type={m.media_type} downloadLabel={t("developer.clientChat.downloadFile")} />
                  )}
                </div>
                <div className="flex items-center gap-1.5 px-1">
                  <span className="font-mono text-[9px] text-text-muted">{timeStr(m.created_at)}</span>
                  {isDev && (
                    <span className={`font-mono text-[9px] ${m.read_at ? "text-cyan-primary" : "text-text-muted"}`}>
                      {m.read_at ? "✓✓" : "✓"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {clientTyping && (
          <div className="flex justify-start">
            <div className="bg-bg-card border border-bg-border px-4 py-3 rounded-tr-lg rounded-tl-sm rounded-br-lg flex items-center gap-1">
              {[0, 1, 2].map((i) => (
                <span key={i} className="size-1.5 rounded-full bg-text-muted animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
              ))}
            </div>
          </div>
        )}

        {uploading && (
          <div className="flex justify-end">
            <div className="bg-cyan-primary/20 border border-cyan-primary/30 px-4 py-2.5 font-mono text-[10px] text-cyan-primary animate-pulse">
              {t("developer.clientChat.uploading")}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-bg-border px-6 py-3 flex items-center gap-3 shrink-0">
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
          className="p-2 text-text-muted hover:text-text-primary transition-colors disabled:opacity-40"
          title={t("developer.clientChat.attachFile")}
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
          placeholder={`${t("developer.clientChat.messagePre")} ${client?.full_name ?? t("developer.clientChat.yourClient")}...`}
          className="flex-1 bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
        />
        <button
          onClick={() => void send()}
          disabled={sending || !input.trim()}
          className="p-2.5 bg-cyan-primary text-bg-base hover:bg-cyan-primary/90 transition-colors disabled:opacity-40"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M14 8L2 2l3 6-3 6 12-6z" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
