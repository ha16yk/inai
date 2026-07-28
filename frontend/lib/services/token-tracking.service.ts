/**
 * Token tracking service.
 * Logs every Gemini call to the token_logs table.
 * Enforces per-user tier limits (daily & monthly).
 */

import { createServerClient } from "@supabase/ssr";
import { TIER_LIMITS, BLOCK_AT, type Tier } from "@/lib/config/rate-limits.config";
import type { GeminiCallResult } from "./gemini.service";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface TokenLog {
  user_id:            string | null;
  endpoint:           string;
  model:              string;
  prompt_tokens:      number;
  completion_tokens:  number;
  total_tokens:       number;
  cost_estimate_usd:  number;
  status:             "success" | "error" | "rate_limited";
}

export interface UsageCheck {
  allowed:      boolean;
  limitType?:   "requests_per_min" | "tokens_daily" | "tokens_monthly";
  retryAfter?:  number; // seconds
  tier:         Tier;
  usedToday:    number;
  usedMonth:    number;
  limitDay:     number | null;
  limitMonth:   number | null;
}

// ── Service role Supabase (no cookies needed) ─────────────────────────────────

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

// ── Log a completed Gemini call ───────────────────────────────────────────────

export async function logTokenUsage(log: TokenLog): Promise<void> {
  const db = svc();
  await db.from("token_logs").insert({
    user_id:           log.user_id,
    endpoint:          log.endpoint,
    model:             log.model,
    prompt_tokens:     log.prompt_tokens,
    completion_tokens: log.completion_tokens,
    total_tokens:      log.total_tokens,
    cost_estimate_usd: log.cost_estimate_usd,
    status:            log.status,
  });
}

// ── Convenience wrapper: log after a successful Gemini result ─────────────────

export async function logGeminiResult(
  result: GeminiCallResult,
  userId: string | null,
  endpoint: string,
  status: "success" | "error" = "success",
): Promise<void> {
  await logTokenUsage({
    user_id:           userId,
    endpoint,
    model:             result.model,
    prompt_tokens:     result.promptTokens,
    completion_tokens: result.completionTokens,
    total_tokens:      result.totalTokens,
    cost_estimate_usd: result.costUsd,
    status,
  });
}

// ── Resolve user's tier ───────────────────────────────────────────────────────

export async function getUserTier(userId: string): Promise<{
  tier:         Tier;
  customLimits: Partial<typeof TIER_LIMITS[Tier]> | null;
}> {
  const db = svc();
  const { data } = await db
    .from("user_tiers")
    .select("tier, custom_requests_per_min, custom_tokens_per_day, custom_tokens_per_month")
    .eq("user_id", userId)
    .single();

  if (!data) return { tier: "free", customLimits: null };

  const tier = (data.tier ?? "free") as Tier;
  const customLimits = (
    data.custom_tokens_per_day != null ||
    data.custom_tokens_per_month != null ||
    data.custom_requests_per_min != null
  ) ? {
    requestsPerMin: data.custom_requests_per_min,
    tokensPerDay:   data.custom_tokens_per_day,
    tokensPerMonth: data.custom_tokens_per_month,
  } : null;

  return { tier, customLimits };
}

// ── Check if user is within limits ───────────────────────────────────────────

export async function checkTokenLimit(userId: string): Promise<UsageCheck> {
  const { tier, customLimits } = await getUserTier(userId);
  const base  = TIER_LIMITS[tier];
  const limits = {
    requestsPerMin: customLimits?.requestsPerMin ?? base.requestsPerMin,
    tokensPerDay:   customLimits?.tokensPerDay   ?? base.tokensPerDay,
    tokensPerMonth: customLimits?.tokensPerMonth ?? base.tokensPerMonth,
  };

  // Admins are always allowed
  if (tier === "admin" && !customLimits) {
    return { allowed: true, tier, usedToday: 0, usedMonth: 0, limitDay: null, limitMonth: null };
  }

  const db  = svc();
  const now = new Date();

  const startOfDay   = new Date(now); startOfDay.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [dayRes, monthRes] = await Promise.all([
    db.from("token_logs")
      .select("total_tokens")
      .eq("user_id", userId)
      .eq("status", "success")
      .gte("created_at", startOfDay.toISOString()),
    db.from("token_logs")
      .select("total_tokens")
      .eq("user_id", userId)
      .eq("status", "success")
      .gte("created_at", startOfMonth.toISOString()),
  ]);

  const usedToday = (dayRes.data ?? []).reduce((s, r) => s + (r.total_tokens ?? 0), 0);
  const usedMonth = (monthRes.data ?? []).reduce((s, r) => s + (r.total_tokens ?? 0), 0);

  const result: UsageCheck = {
    allowed: true,
    tier,
    usedToday,
    usedMonth,
    limitDay:   limits.tokensPerDay,
    limitMonth: limits.tokensPerMonth,
  };

  if (limits.tokensPerDay != null && usedToday >= limits.tokensPerDay * BLOCK_AT) {
    const secondsUntilMidnight = Math.ceil(
      (new Date(startOfDay.getTime() + 86_400_000).getTime() - now.getTime()) / 1000,
    );
    return { ...result, allowed: false, limitType: "tokens_daily", retryAfter: secondsUntilMidnight };
  }

  if (limits.tokensPerMonth != null && usedMonth >= limits.tokensPerMonth * BLOCK_AT) {
    const startNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const retryAfter = Math.ceil((startNextMonth.getTime() - now.getTime()) / 1000);
    return { ...result, allowed: false, limitType: "tokens_monthly", retryAfter };
  }

  return result;
}

// ── Aggregate metrics for admin dashboard ─────────────────────────────────────

export async function getTokenMetrics(days = 30) {
  const db      = svc();
  const since   = new Date(Date.now() - days * 86_400_000).toISOString();
  const today   = new Date(); today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

  const [allTime, todayRes, monthRes, topUsers, trend] = await Promise.all([
    // Total tokens
    db.from("token_logs").select("total_tokens, cost_estimate_usd").eq("status", "success"),

    // Today
    db.from("token_logs").select("total_tokens").eq("status", "success").gte("created_at", today.toISOString()),

    // This month
    db.from("token_logs").select("total_tokens, cost_estimate_usd").eq("status", "success").gte("created_at", monthStart.toISOString()),

    // Top 10 users
    db.from("token_logs")
      .select("user_id, total_tokens")
      .eq("status", "success")
      .gte("created_at", since)
      .not("user_id", "is", null),

    // Trend: last N days
    db.from("token_logs")
      .select("created_at, total_tokens")
      .eq("status", "success")
      .gte("created_at", since)
      .order("created_at", { ascending: true }),
  ]);

  const totalTokens  = (allTime.data ?? []).reduce((s, r) => s + (r.total_tokens ?? 0), 0);
  const totalCost    = (allTime.data ?? []).reduce((s, r) => s + Number(r.cost_estimate_usd ?? 0), 0);
  const todayTokens  = (todayRes.data ?? []).reduce((s, r) => s + (r.total_tokens ?? 0), 0);
  const monthTokens  = (monthRes.data ?? []).reduce((s, r) => s + (r.total_tokens ?? 0), 0);
  const monthCost    = (monthRes.data ?? []).reduce((s, r) => s + Number(r.cost_estimate_usd ?? 0), 0);
  const totalRequests = (allTime.data ?? []).length;
  const avgTokens     = totalRequests > 0 ? Math.round(totalTokens / totalRequests) : 0;

  // Top users aggregation
  const userMap = new Map<string, number>();
  (topUsers.data ?? []).forEach((r) => {
    userMap.set(r.user_id, (userMap.get(r.user_id) ?? 0) + (r.total_tokens ?? 0));
  });
  const topUsersList = [...userMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([user_id, tokens]) => ({ user_id, tokens }));

  // Daily trend
  const dayMap = new Map<string, number>();
  (trend.data ?? []).forEach((r) => {
    const day = r.created_at.slice(0, 10);
    dayMap.set(day, (dayMap.get(day) ?? 0) + (r.total_tokens ?? 0));
  });
  const trendData = [...dayMap.entries()]
    .sort()
    .map(([date, tokens]) => ({ date, tokens }));

  return {
    totalTokens,
    totalCost,
    todayTokens,
    monthTokens,
    monthCost,
    totalRequests,
    avgTokens,
    topUsers:  topUsersList,
    trendData,
  };
}
