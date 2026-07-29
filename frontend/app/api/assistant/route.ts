import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createHash } from "crypto";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";
import { ASSISTANT_SYSTEM_PROMPT } from "@/lib/data/assistant-kb";

/* ── User context loader ── */
interface QuizAnswers {
  industry?: string; company_stage?: string; team_size?: string;
  primary_dept?: string; primary_pain?: string; pain_description?: string;
  data_availability?: string; primary_goal?: string; timeline?: string;
  tech_readiness?: string; top_recommendations?: string[]; answered_at?: string;
}

interface UserProfile {
  full_name?: string; company_name?: string; industry?: string;
  quiz_answers?: QuizAnswers | null; role?: string;
}

async function getUserContext(): Promise<{ profile: UserProfile | null; userId: string | null }> {
  try {
    const cookieStore = await cookies();

    // Verify the JWT locally; gotrue only for an expired-but-refreshable session.
    let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

    if (!userId) {
      const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
      );
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return { profile: null, userId: null };
      userId = user.id;
    }

    const svc = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => [], setAll: () => {} } },
    );
    const { data } = await svc
      .from("profiles")
      .select("full_name, company_name, industry, quiz_answers, role")
      .eq("id", userId)
      .single();

    return { profile: data as UserProfile | null, userId };
  } catch {
    return { profile: null, userId: null };
  }
}

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

function buildSystemPrompt(base: string, profile: UserProfile | null): string {
  if (!profile) return base;

  const parts: string[] = [];
  if (profile.full_name) parts.push(`- Name: ${profile.full_name}`);
  if (profile.company_name) parts.push(`- Company: ${profile.company_name}`);
  if (profile.industry) parts.push(`- Industry: ${profile.industry}`);

  const qa = profile.quiz_answers;
  if (qa) {
    if (qa.company_stage)     parts.push(`- Company stage: ${qa.company_stage}`);
    if (qa.team_size)         parts.push(`- Team size: ${qa.team_size}`);
    if (qa.primary_dept)      parts.push(`- Main dept with challenge: ${qa.primary_dept}`);
    if (qa.primary_pain)      parts.push(`- Primary pain: ${qa.primary_pain}`);
    if (qa.pain_description)  parts.push(`- Problem detail: ${qa.pain_description}`);
    if (qa.primary_goal)      parts.push(`- 12-month goal: ${qa.primary_goal}`);
    if (qa.timeline)          parts.push(`- Timeline: ${qa.timeline}`);
    if (qa.tech_readiness)    parts.push(`- Tech readiness: ${qa.tech_readiness}`);
    if (qa.data_availability) parts.push(`- Data maturity: ${qa.data_availability}`);
    if (qa.top_recommendations?.length) {
      parts.push(`- AI recommended solutions: ${qa.top_recommendations.join(", ")}`);
    }
  }

  if (parts.length === 0) return base;

  return `${base}

---

## Current User Context (authenticated client — use this to personalise your response)

${parts.join("\n")}

Use the above to tailor your answers directly to this person's situation. Reference their specific pain point or goal where relevant. Do not repeat all of this back to them — just use it to give a more relevant answer.`;
}

/**
 * Call OpenRouter with model fallback (free tier first, then a smaller free
 * fallback if the primary returns rate-limit / server / empty errors).
 */
interface ChatTurn { role: string; content: string }

async function callOpenRouter(messages: ChatTurn[], apiKey: string): Promise<string> {
  const models = [
    "meta-llama/llama-3.3-70b-instruct:free",
    "google/gemma-2-9b-it:free",
    "meta-llama/llama-3.2-3b-instruct:free",
    "mistralai/mistral-7b-instruct:free",
    "nousresearch/hermes-3-llama-3.1-405b:free",
  ];

  const headers = {
    "Authorization": `Bearer ${apiKey}`,
    "Content-Type":  "application/json",
    "HTTP-Referer":  "https://inai.am",
    "X-Title":       "InAI Assistant",
  };

  let lastErr: Error | null = null;

  for (const model of models) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          max_tokens:  512,
          temperature: 0.7,
          messages,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        const err = Object.assign(new Error(`${model} → ${res.status}: ${text.slice(0, 200)}`), { status: res.status });
        console.error("[assistant/openrouter]", err.message);
        if (res.status === 401) throw err;
        lastErr = err;
        continue;
      }

      const data = await res.json() as { choices?: { message?: { content?: string } }[] };
      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        lastErr = new Error(`${model}: empty response`);
        console.warn("[assistant/openrouter]", lastErr.message);
        continue;
      }
      return reply;
    } catch (err) {
      lastErr = err as Error;
      if ((err as { status?: number })?.status === 401) throw err;
    }
  }

  throw lastErr ?? new Error("All OpenRouter models failed");
}

/* ── Rate limiting (per IP, 20 req / 60s) — Upstash sliding window ── */
import { ratelimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/security/client-ip";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  /* Body size guard */
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 16_384) {
    return NextResponse.json({ error: "Request too large" }, { status: 413 });
  }

  /* IP rate limit */
  const ip = clientIp(req);
  if (!(await ratelimit("assistant", ip, { limit: 20, windowSec: 60 }))) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }

  /* Load user context for personalised system prompt (non-blocking) */
  const { profile, userId } = await getUserContext();
  const systemPrompt = buildSystemPrompt(ASSISTANT_SYSTEM_PROMPT, profile);
  const ipHash = hashIp(ip);

  let body: { messages?: ChatMessage[]; session_token?: string };
  try { body = await req.json() as typeof body; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }
  const messages = body.messages;
  const sessionToken = typeof body.session_token === "string" ? body.session_token.slice(0, 64) : null;

  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    return NextResponse.json({ error: "messages required" }, { status: 400 });
  }

  /* Validate and sanitise */
  const sanitised: ChatMessage[] = messages
    .slice(-20)
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role:    m.role,
      content: String(m.content).slice(0, 2000),
    }));

  const lastMessage = sanitised.at(-1);
  if (!lastMessage || lastMessage.role !== "user") {
    return NextResponse.json({ error: "Last message must be from user" }, { status: 400 });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;

  // Helper: persist user + reply to assistant_conversations (fire-and-forget)
  function persistConversation(userContent: string, replyContent: string) {
    const db = svc();
    const base = { user_id: userId, ip_hash: ipHash, session_token: sessionToken };
    db.from("assistant_conversations").insert([
      { ...base, role: "user",      content: userContent.slice(0, 2500) },
      { ...base, role: "assistant", content: replyContent.slice(0, 2500) },
    ]).then(({ error }) => {
      if (error) console.error("[assistant] conversation persist failed:", error.message);
    });
  }

  // Always go through OpenRouter — no canned keyword fallbacks. Previous
  // versions returned hardcoded replies on missing key / 429 / errors, which
  // produced identical "smart fallback" text for similar queries and masked
  // real outages. We now surface the failure to the client.
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI service is not configured. Please contact support." },
      { status: 503 },
    );
  }

  try {
    console.log("[assistant] calling OpenRouter, msgs=", sanitised.length);
    const reply = await callOpenRouter(
      [{ role: "system", content: systemPrompt }, ...sanitised],
      apiKey,
    );
    persistConversation(lastMessage.content, reply);
    return NextResponse.json({ reply });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 0;
    console.error("[assistant] OpenRouter failed status=" + status + " —", err);
    if (status === 429) {
      return NextResponse.json(
        { error: "Our AI is rate-limited right now. Please try again in a minute." },
        { status: 429 },
      );
    }
    return NextResponse.json(
      { error: "AI is temporarily unavailable. Please try again, or email hello@inai.am." },
      { status: 502 },
    );
  }
}
