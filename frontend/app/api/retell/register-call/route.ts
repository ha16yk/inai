import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const AGENT_MAP: Record<string, string | undefined> = {
  sales:     process.env.RETELL_AGENT_ID_SALES,
  support:   process.env.RETELL_AGENT_ID_SUPPORT,
  scheduler: process.env.RETELL_AGENT_ID_SCHEDULER,
};

// Unauthenticated users are capped at 1 minute per call
const GUEST_MAX_DURATION_MS = 60_000;

// Rate limit: 5 calls/hour per IP (Retell calls are expensive)
const _retellRateStore = new Map<string, { count: number; resetAt: number }>();
function isRetellRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = _retellRateStore.get(ip);
  if (!rec || now > rec.resetAt) {
    _retellRateStore.set(ip, { count: 1, resetAt: now + 3_600_000 });
    return false;
  }
  if (rec.count >= 5) return true;
  rec.count += 1;
  return false;
}

export async function POST(req: NextRequest) {
  // Body size limit (1 KB is more than enough for agentType)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 1_024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Rate limit by IP before doing anything expensive
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (isRetellRateLimited(ip)) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "3600", "Content-Type": "text/plain" },
    });
  }
  const apiKey = process.env.RETELL_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Retell AI not configured" }, { status: 503 });
  }

  const { agentType } = (await req.json().catch(() => ({}))) as { agentType?: string };
  const agentId = AGENT_MAP[agentType ?? "sales"] ?? AGENT_MAP["sales"];

  if (!agentId) {
    return NextResponse.json({ error: "Agent ID not configured" }, { status: 503 });
  }

  // Check auth — guests get a hard 60-second cap enforced by Retell
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: () => {},
      },
    },
  );
  const { data: { user } } = await supabase.auth.getUser();
  const isGuestCall = !user;

  const retellBody: Record<string, unknown> = { agent_id: agentId };
  if (isGuestCall) {
    retellBody.max_call_duration_ms = GUEST_MAX_DURATION_MS;
  }

  const res = await fetch("https://api.retellai.com/v2/create-web-call", {
    method: "POST",
    headers: {
      "Content-Type":  "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify(retellBody),
  });

  if (!res.ok) {
    console.error("[retell] API error:", res.status, await res.text());
    return NextResponse.json({ error: "Failed to create call" }, { status: 502 });
  }

  const data = await res.json() as { access_token: string };
  // Return isGuestCall so the client can show the countdown timer
  return NextResponse.json({ accessToken: data.access_token, isGuestCall });
}
