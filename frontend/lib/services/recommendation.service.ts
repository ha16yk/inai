/**
 * Discover page recommendation service.
 *
 * Architecture:
 *   1. scoreAndRank()  → deterministic, no LLM, fully testable
 *   2. Gemini          → generates human-readable `reason` for each ranked solution
 *
 * Gemini is NEVER used for ranking — only for copy generation.
 * This means the ranking is consistent and auditable.
 */

import { scoreAndRank, type ScoringInput, type SolutionSlug } from "./scoring.service";
import { geminiGenerateJSON } from "./gemini.service";
import { logGeminiResult } from "./token-tracking.service";
import { fetchSimilarPatterns, type PatternInsight } from "./discover-learning.service";
import { GEMINI_CONFIG } from "@/lib/config/gemini.config";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface UserContext extends ScoringInput {
  user_id:          string | null;
  pain_description: string;
  team_size:        string;
  timestamp:        string;
}

export interface Recommendation {
  solution_slug:   string;
  title:           string;
  reason:          string;
  relevance_score: number;
  priority:        "high" | "medium" | "low";
}

// ── In-memory cache (15-min TTL) ──────────────────────────────────────────────

interface CacheEntry { data: Recommendation[]; expiresAt: number }
const _cache = new Map<string, CacheEntry>();

function cacheKey(ctx: UserContext): string {
  return `${ctx.primary_pain}:${ctx.industry}:${ctx.primary_dept}:${ctx.tech_readiness}`;
}
function fromCache(key: string): Recommendation[] | null {
  const entry = _cache.get(key);
  if (!entry || Date.now() > entry.expiresAt) { _cache.delete(key); return null; }
  return entry.data;
}
function toCache(key: string, data: Recommendation[]): void {
  _cache.set(key, { data, expiresAt: Date.now() + 15 * 60_000 });
}

// ── Cold-start fallback ───────────────────────────────────────────────────────

/** Scoring slugs are an internal vocabulary. Public links must be real catalogue slugs. */
const CATALOGUE_SLUG: Record<SolutionSlug, string> = {
  "crm-automation":         "ai-sales-pipeline",
  "ai-customer-support":    "customer-support-crm",
  "analytics-platform":     "real-time-business-dashboard",
  "voice-ai-agent":         "voice-ai-receptionist",
  "erp-automation":         "inventory-management-system",
  "invoice-extraction":     "invoice-billing-automation",
  "computer-vision":        "defect-detection-system",
  "hr-automation":          "hr-payroll-automation",
  "marketing-automation":   "email-sms-marketing-sequences",
  "predictive-maintenance": "product-quality-inspection",
};

export const COLD_START_RECOMMENDATIONS: Recommendation[] = [
  { solution_slug: CATALOGUE_SLUG["crm-automation"],      title: "CRM & Sales Automation",        reason: "Most businesses start with sales intelligence to close more deals.",      relevance_score: 0.90, priority: "high"   },
  { solution_slug: CATALOGUE_SLUG["ai-customer-support"], title: "AI Customer Support",           reason: "24/7 automated support reduces costs and improves customer satisfaction.", relevance_score: 0.85, priority: "high"   },
  { solution_slug: CATALOGUE_SLUG["analytics-platform"],  title: "Business Analytics Platform",   reason: "Data-driven decisions are the foundation of any AI transformation.",      relevance_score: 0.80, priority: "high"   },
  { solution_slug: CATALOGUE_SLUG["voice-ai-agent"],      title: "Voice AI Receptionist",         reason: "Automate inbound calls and appointment scheduling instantly.",             relevance_score: 0.75, priority: "medium" },
  { solution_slug: CATALOGUE_SLUG["erp-automation"],      title: "ERP & Operations Automation",   reason: "Streamline inventory, procurement, and production workflows.",             relevance_score: 0.70, priority: "medium" },
  { solution_slug: CATALOGUE_SLUG["invoice-extraction"],  title: "Document & Invoice Extraction", reason: "Eliminate manual data entry from invoices and documents.",                relevance_score: 0.65, priority: "medium" },
];

// ── Template reasons (fallback if Gemini call fails) ─────────────────────────

const FALLBACK_REASONS: Record<SolutionSlug, string> = {
  "crm-automation":       "Automates lead follow-ups, pipeline tracking, and sales workflows to recover lost revenue.",
  "ai-customer-support":  "Handles repetitive support queries 24/7, reducing ticket volume and improving response time.",
  "analytics-platform":   "Centralises your data into live dashboards so you can make decisions based on facts, not guesses.",
  "voice-ai-agent":       "Answers inbound calls instantly, qualifies leads, and books appointments without any manual effort.",
  "erp-automation":       "Connects inventory, procurement, and production into one automated workflow.",
  "invoice-extraction":   "Extracts data from invoices and documents automatically, eliminating manual data entry.",
  "computer-vision":      "Detects quality defects, monitors production lines, and enforces compliance in real time.",
  "hr-automation":        "Screens CVs, automates onboarding workflows, and reduces time-to-hire significantly.",
  "marketing-automation": "Automates lead nurturing, email sequences, and ad optimisation to grow pipeline.",
  "predictive-maintenance": "Analyses sensor data to predict equipment failures before they cause downtime.",
};

// ── Gemini prompt for reason generation ──────────────────────────────────────

function buildReasonPrompt(
  ctx: UserContext,
  ranked: { slug: string; title: string }[],
  patterns: PatternInsight[],
): string {
  const historicalContext = patterns.length > 0
    ? patterns
        .slice(0, 3)
        .map((p) =>
          `${p.slug}: ${Math.round(p.score * 100)}% relevance score across ${p.bookings} similar engagements (confidence: ${Math.round(p.confidence * 100)}%)`,
        )
        .join("; ")
    : null;

  return JSON.stringify({
    user: {
      industry:         ctx.industry,
      company_stage:    ctx.company_stage,
      team_size:        ctx.team_size,
      primary_dept:     ctx.primary_dept,
      primary_pain:     ctx.primary_pain,
      primary_goal:     ctx.primary_goal,
      tech_readiness:   ctx.tech_readiness,
      timeline:         ctx.timeline,
      pain_description: ctx.pain_description,
    },
    ...(historicalContext && {
      historical_patterns: historicalContext,
      historical_note:
        "Real adoption data from similar businesses. Integrate this evidence into your reasoning where applicable.",
    }),
    solutions_to_explain: ranked.map((r) => ({ slug: r.slug, title: r.title })),
    instruction:
      "You are an expert B2B AI transformation consultant. " +
      "For each solution in solutions_to_explain, write ONE precise, professional sentence (max 25 words) " +
      "that explains exactly why it addresses THIS user's specific situation. " +
      "Reference pain_description details and, if available, historical adoption patterns for credibility. " +
      "Be specific — name the problem, not generic benefits. " +
      "Return only a JSON object: { [slug]: reason_string }. No markdown, no explanation.",
  });
}

// ── Main entry point ──────────────────────────────────────────────────────────

export async function getRecommendations(ctx: UserContext): Promise<Recommendation[]> {
  const hasContext = ctx.primary_pain || ctx.industry || ctx.primary_dept;
  if (!hasContext) return COLD_START_RECOMMENDATIONS;

  const key    = cacheKey(ctx);
  const cached = fromCache(key);
  if (cached) return cached;

  // Step 1: Deterministic ranking (no LLM)
  const ranked = scoreAndRank(ctx);

  // Step 2: Load historical patterns to enrich the Gemini prompt
  let patterns: PatternInsight[] = [];
  try {
    patterns = await fetchSimilarPatterns({
      industry:      ctx.industry,
      primary_pain:  ctx.primary_pain,
      company_stage: ctx.company_stage,
    });
  } catch {
    // Non-critical — proceed without historical context
  }

  // Step 3: Generate reasons via Gemini research model
  let reasons: Partial<Record<string, string>> = {};
  try {
    const { data, meta } = await geminiGenerateJSON<Record<string, string>>(
      buildReasonPrompt(ctx, ranked, patterns),
      {
        systemPrompt:
          "You are a senior B2B AI transformation consultant with deep expertise across industries. " +
          "Your role is to write precise, evidence-based recommendations that directly address the specific " +
          "business pain described. Always be concrete, professional, and contextually accurate. " +
          "Return only the JSON object — no markdown, no preamble.",
        temperature:  0.3,
        model:        GEMINI_CONFIG.researchModel,
      },
    );
    reasons = data ?? {};
    await logGeminiResult(
      meta as Parameters<typeof logGeminiResult>[0],
      ctx.user_id,
      "/api/discover/recommendations",
    );
  } catch {
    // Gemini failure is non-fatal — fall back to template reasons
  }

  // Step 4: Merge ranking + reasons
  const result: Recommendation[] = ranked.map((s) => ({
    solution_slug:   CATALOGUE_SLUG[s.slug],
    title:           s.title,
    reason:          reasons[s.slug] ?? FALLBACK_REASONS[s.slug] ?? "",
    relevance_score: s.score,
    priority:        s.priority,
  }));

  toCache(key, result);
  return result;
}
