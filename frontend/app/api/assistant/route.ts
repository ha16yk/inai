import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createHash } from "crypto";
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
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { profile: null, userId: null };

    const svc = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { cookies: { getAll: () => [], setAll: () => {} } },
    );
    const { data } = await svc
      .from("profiles")
      .select("full_name, company_name, industry, quiz_answers, role")
      .eq("id", user.id)
      .single();

    return { profile: data as UserProfile | null, userId: user.id };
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

/* ── Rate limiting (per IP, 20 req / 60s) ── */
const _store = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = _store.get(ip);
  if (!rec || now > rec.resetAt) {
    _store.set(ip, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  if (rec.count >= 20) return true;
  rec.count++;
  return false;
}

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
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (isRateLimited(ip)) {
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

  const apiKey = process.env.GEMINI_API_KEY;

  // Helper: persist user + reply to assistant_conversations (fire-and-forget)
  function persistConversation(userContent: string, replyContent: string) {
    const db = svc();
    const base = { user_id: userId, ip_hash: ipHash, session_token: sessionToken };
    db.from("assistant_conversations").insert([
      { ...base, role: "user",      content: userContent.slice(0, 2500) },
      { ...base, role: "assistant",  content: replyContent.slice(0, 2500) },
    ]).then(({ error }) => {
      if (error) console.error("[assistant] conversation persist failed:", error.message);
    });
  }

  if (!apiKey) {
    const fallback = getFallback(lastMessage.content);
    persistConversation(lastMessage.content, fallback);
    return NextResponse.json({ reply: fallback }, { status: 200 });
  }

  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(apiKey);

    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
      systemInstruction: systemPrompt,
      generationConfig: {
        maxOutputTokens: 512,
        temperature: 0.7,
      },
    });

    /* Build Gemini history (all but last message) */
    const history = sanitised.slice(0, -1).map((m) => ({
      role:  m.role === "user" ? "user" : "model",
      parts: [{ text: m.content }],
    }));

    const chat   = model.startChat({ history });
    const result = await chat.sendMessage(lastMessage.content);
    const reply  = result.response.text()?.trim();

    if (!reply) throw new Error("Empty response from Gemini");

    persistConversation(lastMessage.content, reply);
    return NextResponse.json({ reply });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 0;
    const msg = String(err);
    const isRetryable = status === 429 || status === 404 || status === 503
      || msg.includes("quota") || msg.includes("Too Many Requests");
    if (isRetryable) {
      /* Quota / transient error — use smart keyword fallback so the widget still works */
      const fallback = getFallback(lastMessage.content);
      persistConversation(lastMessage.content, fallback);
      return NextResponse.json({ reply: fallback }, { status: 200 });
    }
    console.error("[assistant] Gemini error:", err);
    const errorReply = "I'm having a moment — please try again. You can also reach us at hello@inai.am.";
    persistConversation(lastMessage.content, errorReply);
    return NextResponse.json({ reply: errorReply }, { status: 200 });
  }
}

/* ── Smart fallback when no API key ── */
function getFallback(message: string): string {
  const m = message.toLowerCase();

  if (/price|cost|how much|pricing|quote/.test(m))
    return "All our solutions are custom-priced based on your specific requirements. The fastest way to get a number is a free 30-min discovery call — we send a proposal within 24 hours. [Book a call here](/book-demo).";

  if (/solution|offer|what do|what can|crm|agent|automat|vision|erp|analytic|dashboard/.test(m))
    return "We have 6 production-ready AI solutions across CRM, AI Agents, Automations, Computer Vision, ERP, and Analytics. Not sure which fits you? [Take our 5-minute AI quiz](/discover) or [browse the full catalog](/solutions).";

  if (/quiz|discover|recomm|which/.test(m))
    return "Our AI Discovery Quiz takes about 5 minutes and gives you a personalised shortlist of solutions for your business. [Start the quiz here](/discover).";

  if (/book|demo|call|meeting|talk/.test(m))
    return "You can book a free 30-minute discovery call and get a tailored proposal within 24 hours. [Schedule your call here](/book-demo).";

  if (/about|who|company|team|Armenia/.test(m))
    return "InAI is an AI solutions company based in Yerevan, Armenia, building custom AI for businesses across Armenia and internationally. [Learn more about us](/about).";

  if (/career|job|work|hire|position/.test(m))
    return "We're growing! Check our open positions at [Careers](/careers) or email hello@inai.am.";

  if (/refer|partner|commission/.test(m))
    return "Our referral programme lets you earn commission for every business you send our way. [See how it works](/referral).";

  if (/hello|hi|hey|start|help/.test(m))
    return "Hi! I'm InAI Assistant — your guide to finding the right AI solution for your business. You can [browse solutions](/solutions), [take our quiz](/discover), or [book a discovery call](/book-demo). What's the challenge you're trying to solve?";

  return "Happy to help! Could you tell me a bit more about what you're looking for? I can help you find the right solution, navigate the site, or answer any questions about InAI. You can also [take our quick quiz](/discover) for a personalised recommendation.";
}
