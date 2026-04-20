/**
 * Discover self-learning service.
 *
 * Manages two feedback loops:
 *   1. fetchSimilarPatterns() → reads historical success data from discover_patterns
 *      to enrich Gemini prompts with real-world context.
 *   2. recordFeedback()       → writes a user interaction to discover_feedback and
 *      upserts the aggregated discover_patterns row so future users benefit.
 *
 * Confidence formula:
 *   confidence = min(1, sample_count / 50)
 *   — reaches full confidence at 50 data-points; stays at 0 below 3 samples.
 */

import { createClient } from "@supabase/supabase-js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ContextBucket {
  industry:      string;
  primary_pain:  string;
  company_stage: string;
}

export interface SolutionScore {
  views:    number;
  bookings: number;
  score:    number;  // 0–1, weighted: bookings count 3×, views count 1×
}

export interface DiscoverPattern {
  industry:        string;
  primary_pain:    string;
  company_stage:   string;
  solution_scores: Record<string, SolutionScore>;
  sample_count:    number;
  confidence:      number;  // 0–1
}

export type FeedbackAction = "view_solution" | "book_demo" | "dismiss";

export interface PatternInsight {
  slug:        string;
  confidence:  number;  // pattern-level confidence
  score:       number;  // solution-level score within pattern
  bookings:    number;
}

// ── Supabase service-role client (server-side only) ───────────────────────────

function svc() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
}

// ── Fetch historical patterns ─────────────────────────────────────────────────

/**
 * Returns the top solutions that worked for users in similar contexts.
 * Only returns patterns with confidence ≥ 0.06 (at least 3 data-points).
 */
export async function fetchSimilarPatterns(
  ctx: ContextBucket,
): Promise<PatternInsight[]> {
  const db = svc();

  // Try exact match first, then progressively loosen
  const queries = [
    { industry: ctx.industry, primary_pain: ctx.primary_pain, company_stage: ctx.company_stage },
    { industry: ctx.industry, primary_pain: ctx.primary_pain, company_stage: "" },
    { industry: ctx.industry, primary_pain: "",               company_stage: "" },
  ];

  for (const q of queries) {
    const { data } = await db
      .from("discover_patterns")
      .select("solution_scores, sample_count, confidence")
      .eq("industry",      q.industry)
      .eq("primary_pain",  q.primary_pain)
      .eq("company_stage", q.company_stage)
      .single();

    if (data && data.confidence >= 0.06) {
      const scores = data.solution_scores as Record<string, SolutionScore>;
      return Object.entries(scores)
        .filter(([, v]) => v.score > 0)
        .sort(([, a], [, b]) => b.score - a.score)
        .slice(0, 5)
        .map(([slug, v]) => ({
          slug,
          confidence: data.confidence as number,
          score:      v.score,
          bookings:   v.bookings,
        }));
    }
  }

  return [];
}

// ── Record user feedback ──────────────────────────────────────────────────────

export async function recordFeedback(
  sessionId:     string,
  solutionSlug:  string,
  action:        FeedbackAction,
  rankPosition:  number,
  ctx:           ContextBucket,
): Promise<void> {
  const db = svc();

  // 1. Insert raw feedback event
  await db.from("discover_feedback").insert({
    session_id:    sessionId,
    solution_slug: solutionSlug,
    action,
    rank_position: rankPosition,
  });

  // 2. Upsert aggregated pattern
  const { data: existing } = await db
    .from("discover_patterns")
    .select("solution_scores, sample_count")
    .eq("industry",      ctx.industry)
    .eq("primary_pain",  ctx.primary_pain)
    .eq("company_stage", ctx.company_stage)
    .single();

  const scores: Record<string, SolutionScore> =
    (existing?.solution_scores as Record<string, SolutionScore>) ?? {};

  const prev: SolutionScore = scores[solutionSlug] ?? { views: 0, bookings: 0, score: 0 };

  const next: SolutionScore = {
    views:    prev.views    + (action === "view_solution" ? 1 : 0),
    bookings: prev.bookings + (action === "book_demo"     ? 1 : 0),
    score:    0,  // recalculated below
  };

  // Weighted score: bookings = 3×, views = 1×  (normalised to 0–1 later)
  next.score = Math.min(1, (next.views + next.bookings * 3) / 50);

  scores[solutionSlug] = next;

  const sampleCount   = (existing?.sample_count ?? 0) + 1;
  const confidence    = Math.min(1, sampleCount / 50);

  await db.from("discover_patterns").upsert(
    {
      industry:        ctx.industry,
      primary_pain:    ctx.primary_pain,
      company_stage:   ctx.company_stage,
      solution_scores: scores,
      sample_count:    sampleCount,
      confidence,
      last_updated:    new Date().toISOString(),
    },
    { onConflict: "industry,primary_pain,company_stage" },
  );
}
