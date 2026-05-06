"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/lib/hooks/useAuth";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  is_read: boolean;
  action_url: string | null;
  created_at: string;
}

const TYPE_ICONS: Record<string, string> = {
  invoice:        "◎",
  new_invoice:    "◎",
  solution:       "◇",
  project:        "◈",
  progress:       "◉",
  stage_change:   "◉",
  new_message:    "◑",
  payment_due:    "⚠",
  general:        "◌",
  default:        "◌",
};

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function NotificationBell({ accentClass = "text-cyan-primary" }: { accentClass?: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const db = createClient();

    const load = async () => {
      const { data } = await db
        .from("notifications")
        .select("id,type,title,body,is_read,action_url,created_at")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20);
      setNotifications((data as Notification[]) ?? []);
      setUnread((data ?? []).filter((n: Notification) => !n.is_read).length);
    };

    void load();

    const channel = db
      .channel(`notif_bell:${user.id}`)
      .on("postgres_changes" as const, {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `client_id=eq.${user.id}`,
      }, (payload: { new: Notification }) => {
        setNotifications(prev => [payload.new, ...prev].slice(0, 20));
        setUnread(n => n + 1);
      })
      .subscribe();

    return () => { void db.removeChannel(channel); };
  }, [user]);

  // Close on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const markAllRead = async () => {
    if (!user) return;
    const db = createClient();
    await db.from("notifications").update({ is_read: true })
      .eq("client_id", user.id).eq("is_read", false);
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    setUnread(0);
  };

  const handleClick = async (n: Notification) => {
    if (!n.is_read && user) {
      const db = createClient();
      await db.from("notifications").update({ is_read: true }).eq("id", n.id);
      setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, is_read: true } : x));
      setUnread(c => Math.max(0, c - 1));
    }
    setOpen(false);
    // Only navigate to internal paths — never to user-supplied external URLs
    // (notifications can be inserted by any authenticated user via RLS, so action_url is untrusted)
    if (n.action_url && n.action_url.startsWith("/") && !n.action_url.startsWith("//")) {
      router.push(n.action_url);
    }
  };

  if (!user) return null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="relative flex items-center justify-center w-8 h-8 rounded-sm border border-bg-border hover:border-cyan-primary/40 text-text-muted hover:text-cyan-primary transition-colors duration-150"
        title="Notifications"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M7 1a4 4 0 0 1 4 4c0 3 1.5 4 1.5 4h-11S3 8 3 5a4 4 0 0 1 4-4z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5.5 9s0 2.5 1.5 2.5S8.5 9 8.5 9" strokeLinecap="round" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 rounded-full bg-red-500 flex items-center justify-center font-mono text-[8px] text-white font-black px-0.5">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-80 z-50 bg-bg-surface border border-bg-border rounded-sm shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-bg-border">
            <span className="font-mono text-xs tracking-wide text-text-primary">Notifications</span>
            {unread > 0 && (
              <button
                onClick={markAllRead}
                className="font-mono text-[9px] text-text-muted hover:text-cyan-primary tracking-widest uppercase transition-colors"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="overflow-y-auto max-h-80">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center font-mono text-[11px] text-text-muted">
                No notifications yet
              </div>
            ) : (
              notifications.map(n => (
                <button
                  key={n.id}
                  onClick={() => void handleClick(n)}
                  className={`w-full text-left flex gap-3 px-4 py-3 border-b border-bg-border/50 hover:bg-bg-card transition-colors duration-100 ${
                    !n.is_read ? "bg-cyan-primary/5" : ""
                  }`}
                >
                  <span className={`text-base shrink-0 mt-0.5 ${accentClass}`}>
                    {TYPE_ICONS[n.type] ?? TYPE_ICONS.default}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`font-mono text-[11px] tracking-wide leading-tight ${!n.is_read ? "text-text-primary" : "text-text-secondary"}`}>
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-cyan-primary mt-1" />
                      )}
                    </div>
                    {n.body && (
                      <p className="font-mono text-[10px] text-text-muted mt-0.5 leading-snug line-clamp-2">
                        {n.body}
                      </p>
                    )}
                    <span className="font-mono text-[9px] text-text-muted mt-1 block">
                      {timeAgo(n.created_at)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
