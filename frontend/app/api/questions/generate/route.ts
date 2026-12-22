/**
 * POST /api/questions/generate
 * Generates adaptive, schema-validated questions via Gemini.
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";
import { generateQuestions, type Difficulty } from "@/lib/services/question.service";
import { checkTokenLimit, logTokenUsage } from "@/lib/services/token-tracking.service";

const VALID_DIFFICULTIES: Difficulty[] = ["beginner", "intermediate", "advanced"];

async function getUser() {
  const cookieStore = await cookies();

  // Local JWT verification, with gotrue kept only for an expired-but-refreshable session.
  const verified = await verifySessionFromCookies(cookieStore.getAll());
  if (verified) return { id: verified.userId };

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 2_048) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: { topic?: unknown; difficulty?: unknown; subtopics?: unknown };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 100) : "";
  if (!topic) {
    return NextResponse.json({ error: "topic is required" }, { status: 400 });
  }

  const difficulty: Difficulty = VALID_DIFFICULTIES.includes(body.difficulty as Difficulty)
    ? (body.difficulty as Difficulty)
    : "beginner";

  const subtopics = Array.isArray(body.subtopics)
    ? (body.subtopics as unknown[]).map(String).slice(0, 5)
    : [];

  const user = await getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Rate-limit check
  if (user) {
    const check = await checkTokenLimit(user.id);
    if (!check.allowed) {
      await logTokenUsage({
        user_id: user.id, endpoint: "/api/questions/generate", model: "gemini-2.0-flash",
        prompt_tokens: 0, completion_tokens: 0, total_tokens: 0,
        cost_estimate_usd: 0, status: "rate_limited",
      });
      return NextResponse.json(
        { error: "rate_limit_exceeded", limit_type: check.limitType, retry_after_seconds: check.retryAfter ?? 3600 },
        { status: 429 },
      );
    }
  }

  const session = await generateQuestions({
    topic,
    difficulty,
    subtopics,
    userId: user?.id,
  });

  return NextResponse.json(session);
}
