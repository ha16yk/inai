/**
 * GET  /api/admin/user-tiers  — all users with tier, usage, cost
 * PATCH /api/admin/user-tiers — update a user's tier / custom limits
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(_req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const db = svc();

  const [profilesRes, tiersRes, authRes, tokenRes] = await Promise.all([
    // All registered users
    db.from("profiles").select("id, full_name, role"),

    // Explicit tier overrides
    db.from("user_tiers").select(
      "user_id, tier, custom_requests_per_min, custom_tokens_per_day, custom_tokens_per_month, updated_at"
    ),

    // Emails from auth.users
    db.auth.admin.listUsers({ perPage: 1000 }),

    // Token usage per user (all time, success only)
    db.from("token_logs")
      .select("user_id, total_tokens, cost_estimate_usd")
      .eq("status", "success")
      .not("user_id", "is", null),
  ]);

  if (profilesRes.error) {
    return NextResponse.json({ error: profilesRes.error.message }, { status: 500 });
  }

  // Build lookup maps
  const tierMap = new Map(
    (tiersRes.data ?? []).map((t) => [t.user_id, t])
  );
  const emailMap = new Map(
    (authRes.data?.users ?? []).map((u) => [u.id, u.email ?? null])
  );

  // Aggregate token usage per user
  const usageMap = new Map<string, { tokens: number; cost: number }>();
  for (const log of tokenRes.data ?? []) {
    const cur = usageMap.get(log.user_id) ?? { tokens: 0, cost: 0 };
    usageMap.set(log.user_id, {
      tokens: cur.tokens + (log.total_tokens ?? 0),
      cost:   cur.cost   + Number(log.cost_estimate_usd ?? 0),
    });
  }

  // Merge: one row per profile
  const rows = (profilesRes.data ?? []).map((p) => {
    const t = tierMap.get(p.id);
    const usage = usageMap.get(p.id) ?? { tokens: 0, cost: 0 };
    return {
      user_id:                 p.id,
      tier:                    t?.tier ?? "free",
      custom_requests_per_min: t?.custom_requests_per_min ?? null,
      custom_tokens_per_day:   t?.custom_tokens_per_day   ?? null,
      custom_tokens_per_month: t?.custom_tokens_per_month ?? null,
      updated_at:              t?.updated_at ?? null,
      profiles: {
        full_name: p.full_name ?? null,
        email:     emailMap.get(p.id) ?? null,
      },
      total_tokens_used: usage.tokens,
      total_cost_usd:    usage.cost,
    };
  });

  // Sort by usage descending
  rows.sort((a, b) => b.total_tokens_used - a.total_tokens_used);

  return NextResponse.json(rows);
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;
  const admin = guard;

  let body: {
    user_id?: string;
    tier?: string;
    custom_requests_per_min?: number | null;
    custom_tokens_per_day?: number | null;
    custom_tokens_per_month?: number | null;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.user_id) return NextResponse.json({ error: "user_id required" }, { status: 400 });

  const VALID_TIERS = ["free", "standard", "premium", "admin"];
  if (body.tier && !VALID_TIERS.includes(body.tier)) {
    return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
  }

  const db = svc();
  const { data, error } = await db
    .from("user_tiers")
    .upsert({
      user_id:                 body.user_id,
      tier:                    body.tier ?? "free",
      custom_requests_per_min: body.custom_requests_per_min ?? null,
      custom_tokens_per_day:   body.custom_tokens_per_day   ?? null,
      custom_tokens_per_month: body.custom_tokens_per_month ?? null,
      updated_at:              new Date().toISOString(),
      updated_by:              admin.userId,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
