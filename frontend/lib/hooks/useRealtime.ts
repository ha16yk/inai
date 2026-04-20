"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface RealtimeOptions<T> {
  table: string;
  filter?: string; // e.g. "user_id=eq.uuid"
  event?: "INSERT" | "UPDATE" | "DELETE" | "*";
  onEvent?: (payload: T) => void;
}

/**
 * Subscribe to a Supabase Realtime channel for a given table.
 * Returns the latest received payload and the current list.
 */
export function useRealtime<T extends { id: string }>({
  table,
  filter,
  event = "*",
  onEvent,
}: RealtimeOptions<T>) {
  const [rows, setRows] = useState<T[]>([]);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase.channel(`realtime:${table}`);
    channel
      .on(
        "postgres_changes" as Parameters<typeof channel.on>[0],
        { event, schema: "public", table, filter },
        (payload: { new: T; old: T; eventType: string }) => {
          onEventRef.current?.(payload.new ?? payload.old);
          setRows((prev) => {
            if (payload.eventType === "INSERT") return [payload.new, ...prev];
            if (payload.eventType === "UPDATE")
              return prev.map((r) => (r.id === payload.new.id ? payload.new : r));
            if (payload.eventType === "DELETE")
              return prev.filter((r) => r.id !== payload.old.id);
            return prev;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [table, filter, event]);

  return rows;
}
