/**
 * POST /api/discover
 * Returns Gemini-powered solution recommendations based on user context.
 * Rate-limited. Results cached 15 min in-memory.
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getRecommendations, type UserContext } from "@/lib/services/recommendation.service";
import { checkTokenLimit, logTokenUsage } from "@/lib/services/token-tracking.service";

async function getUser() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

// IP rate limit for anonymous callers (Gemini calls are expensive)
const _discoverIpStore = new Map<string, { count: number; resetAt: number }>();
function isDiscoverIpRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = _discoverIpStore.get(ip);
  if (!rec || now > rec.resetAt) {
    _discoverIpStore.set(ip, { count: 1, resetAt: now + 3_600_000 });
    return false;
  }
  if (rec.count >= 10) return true;
  rec.count += 1;
  return false;
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (isDiscoverIpRateLimited(ip)) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "3600", "Content-Type": "text/plain" },
    });
  }

  let body: Partial<UserContext>;
  try {
    body = await req.json() as Partial<UserContext>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const user = await getUser();

  // Rate-limit check for authenticated users
  if (user) {
    const check = await checkTokenLimit(user.id);
    if (!check.allowed) {
      await logTokenUsage({
        user_id: user.id, endpoint: "/api/discover", model: "gemini-2.0-flash",
        prompt_tokens: 0, completion_tokens: 0, total_tokens: 0,
        cost_estimate_usd: 0, status: "rate_limited",
      });
      return NextResponse.json(
        { error: "rate_limit_exceeded", limit_type: check.limitType, retry_after_seconds: check.retryAfter ?? 3600 },
        { status: 429 },
      );
    }
  }

  const anythingElse = String((body as Record<string, unknown>).anything_else ?? "").slice(0, 600);

  const ctx: UserContext = {
    user_id:           user?.id ?? null,
    company_stage:     String(body.company_stage     ?? ""),
    industry:          String(body.industry          ?? ""),
    team_size:         String(body.team_size         ?? ""),
    primary_pain:      String(body.primary_pain      ?? ""),
    primary_dept:      String(body.primary_dept      ?? ""),
    data_availability: String(body.data_availability ?? ""),
    pain_description:  String(body.pain_description  ?? ""),
    primary_goal:      String(body.primary_goal      ?? ""),
    timeline:          String(body.timeline          ?? ""),
    tech_readiness:    String(body.tech_readiness    ?? ""),
    timestamp:         new Date().toISOString(),
  };

  const recommendations = await getRecommendations(ctx);

  // ── Persist discover session & messages ───────────────────────────────────
  const db2 = svc();
  let sessionId: string | null = null;
  try {
    const fullAnswers = { ...ctx, anything_else: anythingElse };
    const { data: session, error: sessionError } = await db2.from("discover_sessions").insert({
      client_id: user?.id ?? null,
      quiz_answers: fullAnswers,
      ai_recommendations: recommendations.slice(0, 5),
      session_summary: `${ctx.industry} ${ctx.company_stage} — ${ctx.primary_pain}`.trim() || null,
    }).select("id").single();

    if (sessionError) {
      console.error("[discover] session insert error:", sessionError.message);
    }

    if (session?.id) {
      sessionId = session.id as string;
      const msgs = [
        ...Object.entries(ctx)
          .filter(([k, v]) => v && k !== "user_id" && k !== "timestamp")
          .map(([k, v]) => ({
            session_id: session.id,
            role: "client" as const,
            content: `${k.replace(/_/g, " ")}: ${v}`,
          })),
        ...recommendations.slice(0, 5).map(r => ({
          session_id: session.id,
          role: "ai" as const,
          content: `[${r.solution_slug}] ${(r as { title?: string }).title ?? r.solution_slug}: ${(r as { reason?: string }).reason ?? ""}`.trim(),
        })),
      ];
      if (msgs.length > 0) {
        const { error: msgsError } = await db2.from("discover_messages").insert(msgs);
        if (msgsError) console.error("[discover] messages insert error:", msgsError.message);
      }
    }
  } catch (err) {
    console.error("[discover] session persistence failed:", err);
  }

  // ── Persist quiz answers ──────────────────────────────────────────────────
  // Save to profiles.quiz_answers (for logged-in users) and leads table
  const db = svc();
  const quizPayload = {
    industry:          ctx.industry,
    company_stage:     ctx.company_stage,
    team_size:         ctx.team_size,
    primary_dept:      ctx.primary_dept,
    primary_pain:      ctx.primary_pain,
    pain_description:  ctx.pain_description,
    data_availability: ctx.data_availability,
    primary_goal:      ctx.primary_goal,
    timeline:          ctx.timeline,
    tech_readiness:    ctx.tech_readiness,
    anything_else:     anythingElse,
    top_recommendations: recommendations.slice(0, 3).map(r => r.solution_slug),
    answered_at: ctx.timestamp,
  };

  if (user) {
    await db.from("profiles").update({
      quiz_answers: quizPayload,
      quiz_completed_at: ctx.timestamp,
      industry: ctx.industry || undefined,
    }).eq("id", user.id);
  }

  // Always save to leads for admin visibility — both logged-in and anonymous
  const leadData: Record<string, unknown> = {
    industry:            ctx.industry,
    company_size:        ctx.team_size,
    problem_description: ctx.pain_description || ctx.primary_pain,
    urgency:             ctx.timeline,
    ai_experience:       ctx.tech_readiness,
    status:              "new",
  };
  if (user) {
    leadData.user_id = user.id;
    const { data: existing } = await db.from("leads").select("id").eq("user_id", user.id).maybeSingle();
    if (existing) {
      await db.from("leads").update(leadData).eq("id", existing.id);
    } else {
      await db.from("leads").insert({ ...leadData, full_name: "", email: "" });
    }
  } else {
    // Anonymous users — still save as a lead so admin can see the inquiry
    await db.from("leads").insert({ ...leadData, full_name: "", email: "" }).then(() => {}, () => {});
  }
  // ─────────────────────────────────────────────────────────────────────────

  return NextResponse.json({ recommendations, cached: false, session_id: sessionId });
}
