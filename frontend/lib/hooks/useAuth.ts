"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

// Module-level cache: survives re-mounts and page navigations within the same tab.
// Keyed by user ID so it's automatically scoped per user.
const _roleCache = new Map<string, string | null>();
// Deduplicate in-flight requests: if two components call useAuth simultaneously,
// only one fetch goes to /api/auth/me.
const _roleFlight = new Map<string, Promise<string | null>>();

async function fetchRoleFromServer(userId: string): Promise<string | null> {
  if (_roleFlight.has(userId)) return _roleFlight.get(userId)!;
  const req = fetch("/api/auth/me")
    .then(r => r.json())
    .then((d: { role?: string | null }) => {
      const role = d.role ?? null;
      _roleCache.set(userId, role);
      _roleFlight.delete(userId);
      return role;
    })
    .catch(() => {
      _roleFlight.delete(userId);
      return null;
    });
  _roleFlight.set(userId, req);
  return req;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();

    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null;
      setUser(u);
      if (u) {
        // Serve from cache instantly — no network round-trip on repeat mounts
        if (_roleCache.has(u.id)) {
          setRole(_roleCache.get(u.id) ?? null);
          setLoading(false);
        } else {
          fetchRoleFromServer(u.id).then(r => {
            setRole(r);
            setLoading(false);
          });
        }
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) {
        if (_roleCache.has(u.id)) {
          setRole(_roleCache.get(u.id) ?? null);
        } else {
          fetchRoleFromServer(u.id).then(r => setRole(r));
        }
      } else {
        _roleCache.clear();
        _roleFlight.clear();
        setRole(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function signOut() {
    _roleCache.clear();
    _roleFlight.clear();
    await createClient().auth.signOut();
  }

  return { user, role, loading, signOut };
}
