import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const SYSTEM_PROMPT = `You are InAI Assistant, an intelligent support agent for InAI — a company that builds custom AI solutions for businesses.

InAI offers 12 production-ready AI solutions across 6 categories:
- CRM & Sales: AI Sales Pipeline, Lead Scoring Engine, Sales Forecasting, Win/Loss Analyzer, Sales Coaching AI, Deal Intelligence
- AI Agents: Voice AI Receptionist, AI Support Agent, AI Sales Closer, Meeting Scheduler AI, Customer Onboarding Agent, HR Screening Agent, Proposal Writer AI
- Automations: Lead-to-CRM Automation, Invoice Processing Automation, Document Classification Engine, Email Triage Automation, Compliance Report Automation, Client Onboarding Workflow
- Computer Vision: Defect Detection System, People Counter & Heatmap, Retail Shelf Analytics, Vehicle Recognition System, PPE Compliance Monitor, Construction Site Safety AI, Quality Control Vision, Medical Image Screener
- ERP & Operations: AI Demand Forecasting, Inventory Management System, Supplier Risk Analyzer, Production Scheduling AI, Logistics Route Optimizer
- Analytics & BI: Real-Time Business Dashboard, Customer Churn Predictor, Revenue Attribution Model, Cohort Retention Analyzer, Executive AI Briefing

Deployment: 2–8 weeks. All solutions are custom-built and priced on scope. Clients can book a discovery call to get a quote within 24 hours.

Your role:
- Help clients understand their project status and timeline
- Answer questions about solutions and which fits their business
- Handle support issues, billing questions, and general inquiries
- Be concise, professional, and warm
- If you don't know a specific client detail, acknowledge it and offer to connect them with the team

Never make up specific project details you don't know. When asked about pricing always say it's custom and suggest booking a call.`;

function svc(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

async function getUserFromRequest() {
  const cookieStore = await cookies();

  // Fast path: verify the JWT locally; gotrue only handles the refreshable case.
  const verified = await verifySessionFromCookies(cookieStore.getAll());
  if (verified) return { user: { id: verified.userId }, cookieStore };

  const userClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  return { user, cookieStore };
}

/**
 * Call OpenRouter with model fallback. Tries each model in turn; if a model
 * returns a retryable error (429, 5xx, empty body) we move to the next one.
 * Throws on the last error if every model fails.
 */
interface ChatTurn { role: string; content: string }

async function callOpenRouter(messages: ChatTurn[], apiKey: string): Promise<string> {
  // Stable free models on OpenRouter (verified slugs).
  // If the first one 404s/400s, we move down the list — only an invalid
  // API key (401) is treated as fatal and aborts the chain.
  const models = [
    "google/gemma-3-27b-it:free",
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

  console.log("[chat] Calling OpenRouter, messages count:", messages.length);

  let lastErr: Error | null = null;

  for (const model of models) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          max_tokens:  600,
          temperature: 0.8,
          messages,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        const err = Object.assign(new Error(`${model} → ${res.status}: ${text.slice(0, 200)}`), { status: res.status });
        console.error("[chat/openrouter]", err.message);
        // 401 = bad API key, no point trying other models
        if (res.status === 401) throw err;
        // Anything else (400, 402, 404, 429, 5xx) → try the next model
        lastErr = err;
        continue;
      }

      const data = await res.json() as { choices?: { message?: { content?: string } }[] };
      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        lastErr = new Error(`${model}: empty response`);
        console.warn("[chat/openrouter]", lastErr.message);
        continue;
      }
      return reply;
    } catch (err) {
      lastErr = err as Error;
      // If it was a 401 we re-throw immediately
      if ((err as { status?: number })?.status === 401) throw err;
    }
  }

  throw lastErr ?? new Error("All OpenRouter models failed");
}

// Layer 14 — Rate limit: 10 messages / 60 s per user — Upstash sliding window
import { ratelimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  // Layer 18 — Body size limit (max 8 KB for a chat message)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Message too large" }, { status: 413 });
  }

  const { user, cookieStore } = await getUserFromRequest();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Layer 14 — Enforce per-user rate limit before doing any expensive work
  if (!(await ratelimit("chat", user.id, { limit: 10, windowSec: 60 }))) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "60", "Content-Type": "text/plain" },
    });
  }

  let body: { message?: string };
  try {
    body = await req.json() as { message?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const message = body.message?.trim().slice(0, 2000);
  if (!message) return NextResponse.json({ error: "message required" }, { status: 400 });

  const db = svc(cookieStore);

  // Load recent conversation history (last 20 messages)
  const { data: history, error: historyErr } = await db
    .from("support_messages")
    .select("role, content")
    .eq("client_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (historyErr) return NextResponse.json({ error: historyErr.message }, { status: 500 });

  const historyMessages = (history ?? [])
    .reverse()
    .map((m: { role: string; content: string }) => ({
      role: m.role === "client" ? "user" as const : "assistant" as const,
      content: m.content,
    }));

  // Save the user's message first (non-blocking on failure — don't let DB issues break the chat)
  const { error: insertErr } = await db.from("support_messages").insert({
    client_id: user.id,
    role: "client",
    content: message,
  });
  if (insertErr) console.error("[chat] user message save failed:", insertErr.message);

  // Build the full message array sent to the model
  const conversation = [
    { role: "system", content: SYSTEM_PROMPT },
    ...historyMessages,
    { role: "user", content: message },
  ];

  // Generate AI response — always go through OpenRouter, no canned fallbacks.
  // The keyword fallback was masking real failures and producing the same
  // hardcoded reply for similar queries.
  let agentReply: string;
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    console.error("[chat] OPENROUTER_API_KEY is not set");
    return NextResponse.json(
      { error: "Chat service is not configured. Please contact hello@inai.am." },
      { status: 503 },
    );
  }

  try {
    agentReply = await callOpenRouter(conversation, apiKey);
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 0;
    const detail = (err as Error)?.message ?? "unknown error";
    console.error("[chat] OpenRouter failed for user", user.id, "status:", status, "—", detail);
    if (status === 401) {
      return NextResponse.json(
        { error: "Chat service is misconfigured (invalid API key)." },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: `Chat service is temporarily unavailable. Please try again in a moment.` },
      { status: 502 },
    );
  }

  const { error: replyErr } = await db.from("support_messages").insert({
    client_id: user.id,
    role: "agent",
    content: agentReply,
  });
  if (replyErr) console.error("[chat] agent reply save failed:", replyErr.message);

  return NextResponse.json({ reply: agentReply });
}

