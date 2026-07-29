import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

/* GET — lightweight availability check, no real Retell call */
export async function GET() {
  const available = !!(
    process.env.RETELL_API_KEY &&
    (process.env.RETELL_AGENT_ID_SALES ||
      process.env.RETELL_AGENT_ID_SUPPORT ||
      process.env.RETELL_AGENT_ID_SCHEDULER ||
      process.env.RETELL_AGENT_ID)
  );
  return NextResponse.json({ available }, { status: available ? 200 : 503 });
}

// Per-agent IDs preferred; fall back to a single generic RETELL_AGENT_ID
// if only that is configured (so the simpler env layout still works).
const AGENT_MAP: Record<string, string | undefined> = {
  sales:     process.env.RETELL_AGENT_ID_SALES     ?? process.env.RETELL_AGENT_ID,
  support:   process.env.RETELL_AGENT_ID_SUPPORT   ?? process.env.RETELL_AGENT_ID,
  scheduler: process.env.RETELL_AGENT_ID_SCHEDULER ?? process.env.RETELL_AGENT_ID,
};

// Rate limit: 5 calls/hour per IP (Retell calls are expensive) — Upstash
import { ratelimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/security/client-ip";

export async function POST(req: NextRequest) {
  // Body size limit (1 KB is more than enough for agentType)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 1_024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Rate limit by IP before doing anything expensive
  const ip = clientIp(req);
  if (!(await ratelimit("retell", ip, { limit: 5, windowSec: 3600 }))) {
    return NextResponse.json(
      { error: "Too many calls. Please wait an hour before trying again." },
      { status: 429, headers: { "Retry-After": "3600" } },
    );
  }
  const apiKey = process.env.RETELL_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Retell AI not configured" }, { status: 503 });
  }

  const { agentType } = (await req.json().catch(() => ({}))) as { agentType?: string };
  const VALID_AGENT_TYPES = ["sales", "support", "scheduler"] as const;
  const safeType: typeof VALID_AGENT_TYPES[number] =
    (VALID_AGENT_TYPES as readonly string[]).includes(agentType ?? "")
      ? (agentType as typeof VALID_AGENT_TYPES[number])
      : "sales";
  const agentId = AGENT_MAP[safeType];

  console.log("[retell] register-call agentType=", agentType, "→ agentId=", agentId ? `${agentId.slice(0, 12)}…` : "(none)");

  if (!agentId) {
    return NextResponse.json({ error: "Agent ID not configured" }, { status: 503 });
  }

  // Check auth — guests get a hard 60-second cap enforced by Retell
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue when that fails.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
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
    userId = user?.id ?? null;
  }

  const isGuestCall = !userId;

  // Retell v2 /create-web-call only accepts: agent_id, agent_version,
  // metadata, retell_llm_dynamic_variables. `max_call_duration_ms` is NOT
  // a valid param here — enforce guest caps via the agent config in Retell
  // dashboard instead. Passing unknown fields can make Retell return a
  // token that fails at LiveKit connect time with a cryptic "Error starting call".
  const retellBody: Record<string, unknown> = { agent_id: agentId };

  let res: Response;
  try {
    res = await fetch("https://api.retellai.com/v2/create-web-call", {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify(retellBody),
    });
  } catch (err) {
    console.error("[retell] fetch failed:", err);
    return NextResponse.json(
      { error: "Could not reach Retell servers — check your network." },
      { status: 502 },
    );
  }

  const rawBody = await res.text();
  if (!res.ok) {
    console.error(`[retell] API error ${res.status}:`, rawBody);
    // Surface Retell's actual error message so the UI can show it
    let retellMsg = "Retell API rejected the request";
    try {
      const parsed = JSON.parse(rawBody) as { error_message?: string; message?: string };
      retellMsg = parsed.error_message ?? parsed.message ?? retellMsg;
    } catch { /* non-JSON body */ }
    return NextResponse.json(
      { error: `${retellMsg} (status ${res.status})`, status: res.status },
      { status: 502 },
    );
  }

  let data: { access_token?: string; call_id?: string };
  try { data = JSON.parse(rawBody); }
  catch {
    console.error("[retell] invalid JSON response:", rawBody);
    return NextResponse.json({ error: "Invalid response from Retell" }, { status: 502 });
  }

  if (!data.access_token) {
    console.error("[retell] no access_token in response:", data);
    return NextResponse.json({ error: "No access token returned from Retell" }, { status: 502 });
  }

  console.log(`[retell] call created ${data.call_id ?? "(no id)"} agent=${agentId} guest=${isGuestCall}`);
  return NextResponse.json({ accessToken: data.access_token, isGuestCall });
}
