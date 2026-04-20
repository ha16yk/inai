import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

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
  const userClient = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await userClient.auth.getUser();
  return { user, cookieStore };
}

// Layer 14 — Rate limit: 10 messages / 60 s per user (Anthropic calls are expensive)
const _chatRateStore = new Map<string, { count: number; resetAt: number }>();
function isChatRateLimited(userId: string): boolean {
  const now = Date.now();
  const rec = _chatRateStore.get(userId);
  if (!rec || now > rec.resetAt) {
    _chatRateStore.set(userId, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  if (rec.count >= 10) return true;
  rec.count += 1;
  return false;
}

export async function POST(req: NextRequest) {
  // Layer 18 — Body size limit (max 8 KB for a chat message)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Message too large" }, { status: 413 });
  }

  const { user, cookieStore } = await getUserFromRequest();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Layer 14 — Enforce per-user rate limit before doing any expensive work
  if (isChatRateLimited(user.id)) {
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
  const { data: history } = await db
    .from("support_messages")
    .select("role, content")
    .eq("client_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  const historyMessages = (history ?? [])
    .reverse()
    .map((m: { role: string; content: string }) => ({
      role: m.role === "client" ? "user" as const : "assistant" as const,
      content: m.content,
    }));

  // Save the user's message first
  const { error: insertErr } = await db.from("support_messages").insert({
    client_id: user.id,
    role: "client",
    content: message,
  });
  if (insertErr) return NextResponse.json({ error: "Failed to save message" }, { status: 500 });

  // Generate AI response
  let agentReply: string;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (apiKey) {
    try {
      const { default: Anthropic } = await import("@anthropic-ai/sdk");
      const client = new Anthropic({ apiKey });

      const response = await client.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 600,
        system: SYSTEM_PROMPT,
        messages: [
          ...historyMessages,
          { role: "user", content: message },
        ],
      });

      agentReply = response.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { type: "text"; text: string }).text)
        .join("") || "I'm sorry, I couldn't generate a response. Please try again.";
    } catch {
      agentReply = "I'm having trouble connecting right now. Please try again in a moment, or reach out to us directly at hello@inai.am";
    }
  } else {
    // Fallback when no API key — smart pattern-based responses
    agentReply = getFallbackReply(message);
  }

  // Save agent reply (non-blocking — still return the reply even if DB write fails)
  db.from("support_messages").insert({
    client_id: user.id,
    role: "agent",
    content: agentReply,
  }).then(({ error }) => { if (error) console.error("[chat] agent reply save failed:", error.message); });

  return NextResponse.json({ reply: agentReply });
}

function getFallbackReply(message: string): string {
  const m = message.toLowerCase();
  if (/price|cost|how much|pricing|quote/.test(m))
    return "All our solutions are custom-scoped and priced based on your specific requirements. The best way to get an accurate quote is to book a free 30-minute discovery call — we'll send a detailed proposal within 24 hours. Would you like me to arrange that?";
  if (/project|status|timeline|when|progress|stage/.test(m))
    return "I can see your project is in progress. For the latest status update I'd recommend checking your dashboard, or I can flag your account manager to send you a detailed update. What specific information do you need?";
  if (/crm|sales|pipeline|lead/.test(m))
    return "Our CRM solutions include AI Sales Pipeline, Lead Scoring Engine, and Sales Forecasting — all deployable in 2–4 weeks. The AI Sales Pipeline gives you real-time deal tracking, AI-powered scoring, and automated follow-ups. Which aspect interests you most?";
  if (/voice|agent|chatbot|bot/.test(m))
    return "Our AI Agents category includes Voice AI Receptionist, AI Support Agent, and AI Sales Closer. These use real voice AI (powered by Retell AI) and can be live-branded as your own. Typical deployment is 2–3 weeks. Want to book a demo?";
  if (/invoice|document|automation|workflow/.test(m))
    return "Our automation solutions can process invoices, classify documents, and route support tickets with 95%+ accuracy. Most clients see ROI within the first month. Would you like specifics on the Invoice Processing or Document Classification solution?";
  if (/vision|detect|camera|image/.test(m))
    return "Our Computer Vision solutions cover defect detection, people counting, retail shelf analytics, and safety compliance. They run on your existing cameras. Which industry are you in?";
  if (/analytic|dashboard|data|report/.test(m))
    return "Our Analytics & BI solutions give you real-time dashboards, churn prediction, and revenue attribution — all connected to your existing data sources. Setup typically takes 1–2 weeks. What metrics matter most to you?";
  if (/hello|hi|hey|good|start/.test(m))
    return "Hello! I'm InAI Assistant. I can help you with project updates, solution recommendations, billing, or any questions about our AI solutions. What can I help you with today?";
  if (/billing|invoice|payment|charge/.test(m))
    return "For billing questions, I'll connect you with our accounts team. They typically respond within a few hours. Can you describe the specific issue so I can pass it on with context?";
  if (/cancel|stop|refund/.test(m))
    return "I understand. Before escalating, could you tell me what's not working as expected? Many concerns are resolved quickly once our team takes a look. I want to make sure we've exhausted every option first.";
  return "Thanks for reaching out! I want to make sure I give you the most accurate answer. Could you provide a bit more detail about what you need? I'm here to help with project status, solution recommendations, billing, or any technical questions.";
}
