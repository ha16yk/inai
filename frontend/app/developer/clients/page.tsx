"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";

interface Client {
  id: string;
  full_name: string | null;
  email: string;
  company_name: string | null;
  last_message: { content: string | null; media_type: string | null; at: string; role: string } | null;
  unread: number;
}

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export default function DeveloperClientsPage() {
  const t = useT();
  const [clients,  setClients]  = useState<Client[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState("");

  useEffect(() => {
    fetch("/api/developer/clients")
      .then(r => r.json())
      .then(d => { setClients(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // Realtime: update last message / unread when new support_messages arrive
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase.channel("dev-clients-inbox")
      .on("postgres_changes" as const, { event: "INSERT", schema: "public", table: "support_messages" },
        (payload: { new: { client_id: string; content: string | null; media_type: string | null; role: string; read_at: string | null; created_at: string } }) => {
          const msg = payload.new;
          setClients(prev => {
            const updated = prev.map(c => {
              if (c.id !== msg.client_id) return c;
              return {
                ...c,
                last_message: { content: msg.content, media_type: msg.media_type, at: msg.created_at, role: msg.role },
                unread: msg.role === "client" && !msg.read_at ? c.unread + 1 : c.unread,
              };
            });
            return [...updated].sort((a, b) => (b.last_message?.at ?? "").localeCompare(a.last_message?.at ?? ""));
          });
        },
      )
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, []);

  const shown = search
    ? clients.filter(c =>
        (c.full_name ?? "").toLowerCase().includes(search.toLowerCase()) ||
        c.email.toLowerCase().includes(search.toLowerCase()) ||
        (c.company_name ?? "").toLowerCase().includes(search.toLowerCase())
      )
    : clients;

  const totalUnread = clients.reduce((s, c) => s + c.unread, 0);

  return (
    <div className="p-8 max-w-3xl">
      <div className="pt-2 pb-6">
        <BracketLabel variant="cyan">{t("developer.clients.badge")}</BracketLabel>
        <div className="flex items-center justify-between mt-2">
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight">
            {t("developer.clients.heading")}
          </h1>
          {totalUnread > 0 && (
            <span className="font-mono text-[10px] text-orange-400 border border-orange-400/30 px-2 py-1">
              {totalUnread} {t("developer.clients.unread")}
            </span>
          )}
        </div>
        <p className="font-mono text-[10px] text-text-muted mt-1">
          {clients.length} {t("developer.clients.assigned")} · <span className="text-green-400">{t("developer.clients.liveUpdates")}</span>
        </p>
      </div>

      {/* Search */}
      {clients.length > 3 && (
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t("developer.clients.searchPlaceholder")}
          className="w-full mb-4 bg-bg-card border border-bg-border px-4 py-2.5 font-body text-sm text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted"
        />
      )}

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
          <div className="size-12 rounded-full bg-bg-card border border-bg-border flex items-center justify-center text-xl">◌</div>
          <p className="font-mono text-[10px] text-text-muted">
            {clients.length === 0
              ? t("developer.clients.noClients")
              : t("developer.clients.noSearch")}
          </p>
        </div>
      ) : (
        <div className="flex flex-col border-t border-bg-border">
          {shown.map(c => (
            <Link
              key={c.id}
              href={`/developer/chat/${c.id}`}
              className="flex items-center gap-4 py-4 border-b border-bg-border hover:bg-bg-card transition-colors px-2 -mx-2"
            >
              <div className="relative shrink-0">
                <div className="size-11 rounded-full bg-violet-400/10 border border-violet-400/30 flex items-center justify-center font-mono text-sm text-violet-400 font-bold">
                  {((c.full_name || c.email || "?")[0]).toUpperCase()}
                </div>
                {c.unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-orange-400 text-bg-base font-mono text-[8px] font-black flex items-center justify-center">
                    {c.unread > 9 ? "9+" : c.unread}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-body text-sm font-semibold text-text-primary truncate">
                    {c.full_name ?? c.email}
                  </span>
                  {c.last_message && (
                    <span className="font-mono text-[9px] text-text-muted shrink-0">{timeAgo(c.last_message.at)}</span>
                  )}
                </div>
                {c.company_name && (
                  <div className="font-mono text-[9px] text-text-muted truncate">{c.company_name}</div>
                )}
                <div className="flex items-center gap-1 mt-0.5">
                  {c.last_message?.role === "developer" && (
                    <span className="font-mono text-[9px] text-text-muted">{t("developer.clients.you")}</span>
                  )}
                  <span className={`font-body text-xs truncate ${c.unread > 0 ? "text-text-primary font-medium" : "text-text-muted"}`}>
                    {c.last_message?.media_type
                      ? `[${c.last_message.media_type}]`
                      : (c.last_message?.content ?? t("developer.clients.noMessages"))}
                  </span>
                </div>
              </div>
              <span className="font-mono text-[10px] text-text-muted shrink-0">→</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
