/**
 * Question generation service.
 * Generates adaptive, schema-validated multiple-choice questions via Gemini.
 * Tracks served questions per user to avoid repetition within 30 days.
 */

import { createHash } from "crypto";
import { geminiGenerateJSON } from "./gemini.service";
import { logGeminiResult } from "./token-tracking.service";
import { createServerClient } from "@supabase/ssr";

// ── Types ─────────────────────────────────────────────────────────────────────

export type Difficulty = "beginner" | "intermediate" | "advanced";

export interface Question {
  id:                      string;
  question:                string;
  options:                 string[];
  correct_answer:          string;
  explanation:             string;
  difficulty:              Difficulty;
  concept_tag:             string;
  estimated_time_seconds:  number;
}

export interface SessionResult {
  questions:    Question[];
  topic:        string;
  difficulty:   Difficulty;
  generated_at: string;
}

export interface SessionScore {
  correct:    number;
  total:      number;
  pct:        number;
  nextLevel:  Difficulty;
}

// ── DB client ─────────────────────────────────────────────────────────────────

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

// ── System prompt ─────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a precision question designer for an AI literacy & business readiness assessment platform.

INPUT: topic, difficulty (beginner|intermediate|advanced), optional subtopics array.

OUTPUT: JSON array of 5–8 questions. Each:
{
  "id": "q_<index>",
  "question": "Clear, concise question (max 2 sentences)",
  "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
  "correct_answer": "A",
  "explanation": "1–2 sentence explanation of why this is correct",
  "difficulty": "beginner|intermediate|advanced",
  "concept_tag": "single core concept",
  "estimated_time_seconds": 30-120
}

RULES:
- One concept per question. Never combine multiple ideas.
- Use plain language for beginners; technical precision for advanced.
- Distractors must reflect real misconceptions, not random values.
- Questions must be self-contained — no "as mentioned above" phrasing.
- Vary types: recall, application, inference, comparison.
- Order by ascending difficulty.
- Respond ONLY with the JSON array. No markdown fences.`;

// ── Question schema validator ─────────────────────────────────────────────────

function isValidQuestion(q: unknown): q is Question {
  if (!q || typeof q !== "object") return false;
  const o = q as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.question === "string" && o.question.length > 0 &&
    Array.isArray(o.options) && o.options.length >= 2 &&
    typeof o.correct_answer === "string" &&
    typeof o.explanation === "string" &&
    ["beginner", "intermediate", "advanced"].includes(o.difficulty as string) &&
    typeof o.concept_tag === "string" &&
    typeof o.estimated_time_seconds === "number"
  );
}

// ── Hash a question for deduplication ────────────────────────────────────────

function hashQuestion(q: string): string {
  return createHash("sha256").update(q.toLowerCase().trim()).digest("hex").slice(0, 16);
}

// ── Filter previously-seen questions ─────────────────────────────────────────

async function filterSeen(userId: string, questions: Question[]): Promise<Question[]> {
  const db      = svc();
  const hashes  = questions.map((q) => hashQuestion(q.question));
  const since   = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const { data } = await db
    .from("question_history")
    .select("question_hash")
    .eq("user_id", userId)
    .gte("served_at", since)
    .in("question_hash", hashes);

  const seen = new Set((data ?? []).map((r) => r.question_hash as string));
  return questions.filter((q) => !seen.has(hashQuestion(q.question)));
}

// ── Record served questions ───────────────────────────────────────────────────

async function recordServed(userId: string, topic: string, questions: Question[]): Promise<void> {
  const db   = svc();
  const rows = questions.map((q) => ({
    user_id:       userId,
    question_hash: hashQuestion(q.question),
    topic,
    served_at:     new Date().toISOString(),
  }));
  await db.from("question_history").insert(rows);
}

// ── Calculate next difficulty after session ───────────────────────────────────

export function calcNextDifficulty(score: SessionScore): Difficulty {
  if (score.pct >= 80) {
    return score.nextLevel === "beginner" ? "intermediate"
         : score.nextLevel === "intermediate" ? "advanced"
         : "advanced";
  }
  if (score.pct >= 50) return score.nextLevel;
  return score.nextLevel === "advanced" ? "intermediate"
       : score.nextLevel === "intermediate" ? "beginner"
       : "beginner";
}

// ── Update user difficulty in profile ────────────────────────────────────────

export async function updateUserDifficulty(
  userId: string,
  topic: string,
  difficulty: Difficulty,
): Promise<void> {
  const db = svc();
  await db.from("user_question_levels")
    .upsert({ user_id: userId, topic, difficulty, updated_at: new Date().toISOString() });
}

// ── Get user's current difficulty for topic ───────────────────────────────────

export async function getUserDifficulty(
  userId: string,
  topic: string,
): Promise<Difficulty> {
  const db = svc();
  const { data } = await db
    .from("user_question_levels")
    .select("difficulty")
    .eq("user_id", userId)
    .eq("topic", topic)
    .single();
  return (data?.difficulty as Difficulty | undefined) ?? "beginner";
}

// ── Main entry point ──────────────────────────────────────────────────────────

export async function generateQuestions(opts: {
  topic:      string;
  difficulty: Difficulty;
  subtopics?: string[];
  userId?:    string;
  maxRetries?: number;
}): Promise<SessionResult> {
  const { topic, difficulty, subtopics = [], userId, maxRetries = 2 } = opts;

  const userPrompt = JSON.stringify({ topic, difficulty, subtopics });

  let questions: Question[] = [];
  let meta: Parameters<typeof logGeminiResult>[0] | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const result = await geminiGenerateJSON<Question[]>(userPrompt, {
      systemPrompt: SYSTEM_PROMPT,
      temperature:  0.6,
      maxTokens:    2048,
    });

    meta = result.meta as Parameters<typeof logGeminiResult>[0];

    // Schema validation — reject and retry if any question is malformed
    const valid = Array.isArray(result.data)
      ? result.data.filter(isValidQuestion)
      : [];

    if (valid.length >= 3) {
      questions = valid;
      break;
    }
    // If < 3 valid questions, retry
  }

  if (meta) {
    await logGeminiResult(meta, userId ?? null, "/api/questions/generate");
  }

  // Filter already-seen questions for authenticated users
  if (userId && questions.length > 0) {
    const unseen = await filterSeen(userId, questions);
    // If too many filtered out, fall back to full set
    questions = unseen.length >= 3 ? unseen : questions;
    await recordServed(userId, topic, questions);
  }

  return {
    questions,
    topic,
    difficulty,
    generated_at: new Date().toISOString(),
  };
}
