/**
 * Authenticated API client for calling the FastAPI backend.
 *
 * Reads the current Supabase session and injects the JWT as a
 * Bearer token so FastAPI's auth middleware can verify the caller.
 *
 * Usage:
 *   const res = await apiFetch("/api/clients/me");
 *   const res = await apiFetch("/api/chat/message", {
 *     method: "POST",
 *     body: JSON.stringify({ message: "hello" }),
 *   });
 */

import { createClient } from "@/lib/supabase/client";

function getSupabase() {
  return createClient();
}

export async function apiFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const supabase = getSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const token = session?.access_token;

  return fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
}
