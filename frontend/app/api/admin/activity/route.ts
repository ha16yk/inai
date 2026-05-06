/**
 * GET /api/admin/activity
 * Returns the last 40 platform events (leads, stage changes, payments,
 * new assignments, unread client messages) sorted newest-first.
 */

import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

interface ActivityEvent {
  id: string;
  type: "lead" | "stage_change" | "payment" | "assignment" | "message" | "error";
  title: string;
  subtitle: string | null;
  created_at: string;
}

export async function GET() {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const db = svc();

  const [leadsRes, notificationsRes, invoicesRes, assignmentsRes, messagesRes] = await Promise.all([
    db.from("leads")
      .select("id, name, email, company, status, created_at")
      .order("created_at", { ascending: false })
      .limit(12),

    db.from("notifications")
      .select("id, title, body, type, created_at")
      .order("created_at", { ascending: false })
      .limit(12),

    db.from("invoices")
      .select("id, solution_name, total_amd, status, created_at")
      .in("status", ["paid", "overdue"])
      .order("created_at", { ascending: false })
      .limit(10),

    db.from("solution_assignments")
      .select("id, status, created_at, solution:solutions(title_en)")
      .order("created_at", { ascending: false })
      .limit(8),

    db.from("support_messages")
      .select("id, content, created_at, client:profiles!client_id(full_name)")
      .eq("role", "client")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const events: ActivityEvent[] = [];

  for (const lead of leadsRes.data ?? []) {
    events.push({
      id: `lead-${lead.id}`,
      type: "lead",
      title: `New lead: ${lead.name}`,
      subtitle: lead.company ?? lead.email ?? null,
      created_at: lead.created_at,
    });
  }

  for (const n of notificationsRes.data ?? []) {
    events.push({
      id: `notif-${n.id}`,
      type: "stage_change",
      title: n.title ?? "Stage updated",
      subtitle: n.body ?? null,
      created_at: n.created_at,
    });
  }

  for (const inv of invoicesRes.data ?? []) {
    events.push({
      id: `inv-${inv.id}`,
      type: "payment",
      title: inv.status === "paid"
        ? `Invoice paid: ${inv.solution_name ?? "Unknown solution"}`
        : `Invoice overdue: ${inv.solution_name ?? "Unknown solution"}`,
      subtitle: inv.total_amd ? `${inv.total_amd.toLocaleString()} AMD` : null,
      created_at: inv.created_at,
    });
  }

  for (const a of assignmentsRes.data ?? []) {
    const sol = a.solution as { title_en?: string } | null;
    events.push({
      id: `asgn-${a.id}`,
      type: "assignment",
      title: `New assignment: ${sol?.title_en ?? "Solution"}`,
      subtitle: a.status,
      created_at: a.created_at,
    });
  }

  for (const m of messagesRes.data ?? []) {
    const client = m.client as { full_name?: string | null } | null;
    events.push({
      id: `msg-${m.id}`,
      type: "message",
      title: `Unread message from ${client?.full_name ?? "client"}`,
      subtitle: m.content ? m.content.slice(0, 60) + (m.content.length > 60 ? "…" : "") : null,
      created_at: m.created_at,
    });
  }

  events.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json(events.slice(0, 40));
}
