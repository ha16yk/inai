"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";

interface Msg {
  id: string;
  sender_role: "admin" | "developer";
  content: string | null;
  media_url: string | null;
  media_type: "image" | "file" | "video" | null;
  read_at: string | null;
  created_at: string;
}

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function MediaPreview({ url, type, downloadLabel }: { url: string; type: string; downloadLabel: string }) {
  if (type === "image") {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1">
        <Image src={url} alt="attachment" width={200} height={150} className="rounded-sm object-cover max-h-36 w-auto" unoptimized />
      </a>
    );
  }
  if (type === "video") {
    return <video src={url} controls className="mt-1 max-w-[200px] rounded-sm" />;
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="mt-1 flex items-center gap-2 border border-current/20 px-3 py-2 hover:opacity-80">
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M2 2h7l3 3v7H2V2z" strokeLinejoin="round" />
        <path d="M9 2v3h3" strokeLinejoin="round" />
      </svg>
      <span className="font-mono text-[10px]">{downloadLabel}</span>
    </a>
  );
}

export default function DeveloperAdminChatPage() {
  const { user }        = useAuth();
  const t = useT();
  const [msgs, setMsgs]         = useState<Msg[]>([]);
  const [input, setInput]       = useState("");
  const [loading, setLoading]   = useState(true);
  const [sending, setSending]   = useState(false);
  const [uploading, setUploading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef   = useRef<HTMLInputElement>(null);

  const syncMsgs = useCallback(() => {
    fetch("/api/developer/admin-chat")
      .then(r => r.json())
      .then(d => {
        if (!Array.isArray(d)) return;
        setMsgs(prev => {
          const pending = prev.filter(m => m.id.startsWith("opt-"));
          setLoading(false);
          return [...d, ...pending];
        });
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    syncMsgs();
    const id = setInterval(syncMsgs, 3000);
    return () => clearInterval(id);
  }, [syncMsgs]);

  useEffect(() => {
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, [msgs]);

  // Realtime
  useEffect(() => {
    if (!user) return;
    const supabase = createClient();
    const ch = supabase.channel(`dev-admin-chat:${user.id}`)
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "dev_messages",
        filter: `developer_id=eq.${user.id}` },
        () => {
          syncMsgs();
          setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [user]);

  async function send() {
    if (!input.trim() || sending) return;
    setSending(true);
    const r = await fetch("/api/developer/admin-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: input.trim() }),
    });
    if (r.ok) {
      const m = await r.json() as Msg;
      setMsgs(prev => [...prev, m]);
      setInput("");
    }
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

    const r = await fetch("/api/developer/admin-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_path: path, media_type }),
    });
    if (r.ok) {
      const m = await r.json() as Msg;
      setMsgs(prev => [...prev, m]);
    }
    setUploading(false);
  }

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <div className="px-8 py-5 border-b border-bg-border shrink-0">
        <BracketLabel variant="cyan">{t("developer.adminChat.badge")}</BracketLabel>
        <h1 className="font-display text-2xl font-black text-text-primary tracking-tight mt-1">{t("developer.adminChat.heading")}</h1>
        <p className="font-mono text-[10px] text-text-muted mt-0.5">{t("developer.adminChat.subtitle")}</p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-8 py-4 flex flex-col gap-3 max-w-3xl w-full">
        {loading && (
          <div className="font-mono text-xs text-text-muted animate-pulse text-center pt-8">{t("developer.adminChat.loading")}</div>
        )}
        {!loading && msgs.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
            <div className="size-10 rounded-full bg-bg-card border border-bg-border flex items-center justify-center text-lg">◉</div>
            <p className="font-mono text-[10px] text-text-muted">{t("developer.adminChat.noMessages")}</p>
          </div>
        )}
        {msgs.map(m => (
          <div key={m.id} className={`flex flex-col gap-0.5 ${m.sender_role === "developer" ? "items-end" : "items-start"}`}>
            <div className="font-mono text-[9px] text-text-muted px-1">
              {m.sender_role === "developer" ? t("developer.adminChat.you") : t("developer.adminChat.admin")} · {timeAgo(m.created_at)}
            </div>
            <div className={`max-w-[70%] px-4 py-2.5 font-body text-sm leading-relaxed ${
              m.sender_role === "developer"
                ? "bg-violet-400/20 border border-violet-400/30 text-text-primary"
                : "bg-bg-card border border-bg-border text-text-primary"
            }`}>
              {m.content && <span>{m.content}</span>}
              {m.media_url && m.media_type && <MediaPreview url={m.media_url} type={m.media_type} downloadLabel={t("developer.adminChat.downloadFile")} />}
            </div>
            {m.sender_role === "developer" && m.read_at && (
              <span className="font-mono text-[8px] text-text-muted px-1">✓ {t("developer.adminChat.seen")}</span>
            )}
          </div>
        ))}
        {uploading && (
          <div className="flex justify-end">
            <div className="px-4 py-2 font-mono text-[10px] text-violet-400 bg-violet-400/10 border border-violet-400/30 animate-pulse">
              {t("developer.adminChat.uploading")}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="px-8 py-4 border-t border-bg-border shrink-0 max-w-3xl w-full">
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept="image/*,video/mp4,.pdf,.doc,.docx,.txt"
          onChange={e => { const f = e.target.files?.[0]; if (f) void uploadMedia(f); e.target.value = ""; }}
        />
        <div className="flex gap-3">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="p-2.5 text-text-muted hover:text-text-primary transition-colors disabled:opacity-40 shrink-0"
            title={t("developer.adminChat.attachFile")}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M15 8.5L8 15.5a4.5 4.5 0 01-6.36-6.36L8.5 2.3a3 3 0 014.24 4.24L6.22 13.06a1.5 1.5 0 01-2.12-2.12L10 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && !e.shiftKey && void send()}
            placeholder={t("developer.adminChat.placeholder")}
            className="flex-1 bg-bg-card border border-bg-border px-4 py-2.5 font-body text-sm text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted"
          />
          <button
            onClick={() => void send()}
            disabled={sending || !input.trim()}
            className="px-5 py-2.5 bg-violet-400 text-bg-base font-mono text-[10px] tracking-widest uppercase hover:bg-violet-300 transition-colors disabled:opacity-40 shrink-0"
          >
            {sending ? "…" : t("developer.adminChat.send")}
          </button>
        </div>
      </div>
    </div>
  );
}
