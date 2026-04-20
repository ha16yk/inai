/**
 * Deterministic solution scoring engine.
 *
 * Ranking is computed purely from a weighted matrix — no LLM involved.
 * Gemini is only called (in recommendation.service.ts) to generate the
 * human-readable `reason` text after ranking is settled.
 *
 * Scoring pipeline:
 *   base(pain) + bonus(industry) + bonus(dept) × multiplier(tech) → normalize → sort
 */

// ── Solution catalogue ────────────────────────────────────────────────────────

export const SOLUTION_SLUGS = [
  "crm-automation",
  "ai-customer-support",
  "analytics-platform",
  "voice-ai-agent",
  "erp-automation",
  "invoice-extraction",
  "computer-vision",
  "hr-automation",
  "marketing-automation",
  "predictive-maintenance",
] as const;

export type SolutionSlug = typeof SOLUTION_SLUGS[number];

export const SOLUTION_TITLES: Record<SolutionSlug, string> = {
  "crm-automation":       "CRM & Sales Automation",
  "ai-customer-support":  "AI Customer Support",
  "analytics-platform":   "Business Analytics Platform",
  "voice-ai-agent":       "Voice AI Receptionist",
  "erp-automation":       "ERP & Operations Automation",
  "invoice-extraction":   "Document & Invoice Extraction",
  "computer-vision":      "Computer Vision Quality Control",
  "hr-automation":        "HR & Recruitment Automation",
  "marketing-automation": "Marketing Automation",
  "predictive-maintenance": "Predictive Maintenance",
};

// ── Input type ────────────────────────────────────────────────────────────────

export interface ScoringInput {
  primary_pain:      string;
  industry:          string;
  primary_dept:      string;
  tech_readiness:    string;
  primary_goal:      string;
  timeline:          string;
  data_availability: string;
  company_stage:     string;
}

// ── Score entry ───────────────────────────────────────────────────────────────

export interface ScoredSolution {
  slug:     SolutionSlug;
  title:    string;
  score:    number;        // normalised 0–1
  priority: "high" | "medium" | "low";
}

// ── Scoring matrices ──────────────────────────────────────────────────────────

type ScoreMap = Partial<Record<SolutionSlug, number>>;

/** Primary signal — pain point drives the bulk of the score */
const PAIN_SCORES: Record<string, ScoreMap> = {
  lost_leads:   { "crm-automation": 10, "marketing-automation": 7, "ai-customer-support": 5, "analytics-platform": 4, "voice-ai-agent": 5 },
  churn:        { "ai-customer-support": 10, "crm-automation": 7, "analytics-platform": 6, "marketing-automation": 4 },
  manual_work:  { "erp-automation": 10, "invoice-extraction": 9, "hr-automation": 6, "crm-automation": 4 },
  quality:      { "computer-vision": 10, "erp-automation": 7, "analytics-platform": 5, "predictive-maintenance": 4 },
  visibility:   { "analytics-platform": 10, "erp-automation": 7, "crm-automation": 5, "computer-vision": 3 },
  inventory:    { "erp-automation": 10, "analytics-platform": 7, "predictive-maintenance": 5, "computer-vision": 3 },
  hiring:       { "hr-automation": 10, "marketing-automation": 5, "analytics-platform": 3, "crm-automation": 2 },
  support_load: { "ai-customer-support": 10, "voice-ai-agent": 8, "marketing-automation": 4, "crm-automation": 3 },
};

/** Industry modifies scores — same pain hits differently across verticals */
const INDUSTRY_BONUSES: Record<string, ScoreMap> = {
  retail:        { "crm-automation": 2, "invoice-extraction": 3, "analytics-platform": 2, "ai-customer-support": 2 },
  healthcare:    { "hr-automation": 3, "ai-customer-support": 2, "computer-vision": 2, "invoice-extraction": 2 },
  finance:       { "invoice-extraction": 4, "analytics-platform": 3, "erp-automation": 2, "crm-automation": 2 },
  manufacturing: { "computer-vision": 4, "erp-automation": 4, "predictive-maintenance": 4, "analytics-platform": 2 },
  logistics:     { "erp-automation": 3, "analytics-platform": 2, "predictive-maintenance": 3, "computer-vision": 2 },
  tech:          { "crm-automation": 2, "analytics-platform": 3, "marketing-automation": 2, "ai-customer-support": 2 },
  realestate:    { "crm-automation": 3, "voice-ai-agent": 3, "analytics-platform": 2, "invoice-extraction": 2 },
  hospitality:   { "voice-ai-agent": 3, "ai-customer-support": 3, "marketing-automation": 2, "crm-automation": 2 },
  education:     { "ai-customer-support": 3, "hr-automation": 2, "analytics-platform": 2, "marketing-automation": 2 },
  other:         {},
};

/** Department adds context for where the pain lives */
const DEPT_BONUSES: Record<string, ScoreMap> = {
  sales:      { "crm-automation": 3, "marketing-automation": 2, "analytics-platform": 1, "voice-ai-agent": 1 },
  support:    { "ai-customer-support": 4, "voice-ai-agent": 3, "crm-automation": 1 },
  marketing:  { "marketing-automation": 4, "analytics-platform": 3, "crm-automation": 2 },
  finance:    { "invoice-extraction": 7, "erp-automation": 3, "analytics-platform": 2 },
  hr:         { "hr-automation": 5, "analytics-platform": 1 },
  operations: { "erp-automation": 4, "predictive-maintenance": 3, "analytics-platform": 2, "computer-vision": 2 },
  it:         { "analytics-platform": 2, "erp-automation": 2, "computer-vision": 1, "predictive-maintenance": 1 },
  executive:  { "analytics-platform": 3, "crm-automation": 2, "erp-automation": 1 },
};

/** Goal colours the preferred category of solution */
const GOAL_BONUSES: Record<string, ScoreMap> = {
  grow_revenue: { "crm-automation": 2, "marketing-automation": 2, "voice-ai-agent": 1 },
  cut_costs:    { "erp-automation": 2, "invoice-extraction": 2, "hr-automation": 1, "ai-customer-support": 1 },
  scale:        { "erp-automation": 2, "crm-automation": 1, "hr-automation": 1, "marketing-automation": 1 },
  cx:           { "ai-customer-support": 3, "voice-ai-agent": 2, "crm-automation": 1 },
  insight:      { "analytics-platform": 3, "computer-vision": 1, "predictive-maintenance": 1 },
  compliance:   { "computer-vision": 2, "erp-automation": 2, "invoice-extraction": 2, "hr-automation": 1 },
};

/**
 * Tech readiness multiplier.
 * Non-technical teams get higher scores for turnkey solutions;
 * expert teams get higher scores for complex/custom solutions.
 */
const TECH_MULTIPLIERS: Record<string, Partial<Record<SolutionSlug, number>>> = {
  low:    { "voice-ai-agent": 1.3, "ai-customer-support": 1.2, "crm-automation": 1.1, "computer-vision": 0.7, "predictive-maintenance": 0.6 },
  medium: {},
  high:   { "computer-vision": 1.2, "predictive-maintenance": 1.2, "erp-automation": 1.1 },
  expert: { "computer-vision": 1.4, "predictive-maintenance": 1.4, "erp-automation": 1.2, "analytics-platform": 1.1 },
};

/** Urgency: push scores up for fast-to-deploy solutions when deadline is tight */
const URGENCY_MULTIPLIERS: Record<string, Partial<Record<SolutionSlug, number>>> = {
  asap:      { "crm-automation": 1.2, "ai-customer-support": 1.2, "voice-ai-agent": 1.2, "analytics-platform": 1.1 },
  "3months": { "crm-automation": 1.1, "ai-customer-support": 1.1 },
  "6months": {},
  "12months":{},
  exploring: {},
};

// ── Scoring algorithm ─────────────────────────────────────────────────────────

function applyMap(scores: Record<SolutionSlug, number>, map: ScoreMap, weight = 1): void {
  for (const [slug, pts] of Object.entries(map) as [SolutionSlug, number][]) {
    scores[slug] = (scores[slug] ?? 0) + pts * weight;
  }
}

function applyMultiplier(scores: Record<SolutionSlug, number>, map: Partial<Record<SolutionSlug, number>>): void {
  for (const [slug, mul] of Object.entries(map) as [SolutionSlug, number][]) {
    if (scores[slug] !== undefined) scores[slug] *= mul;
  }
}

/**
 * Score and rank all solutions for a given user context.
 * Returns top `limit` solutions (default 6).
 */
export function scoreAndRank(input: ScoringInput, limit = 6): ScoredSolution[] {
  // Initialise all scores at 0
  const raw = Object.fromEntries(
    SOLUTION_SLUGS.map((s) => [s, 0])
  ) as Record<SolutionSlug, number>;

  // 1. Pain (primary signal — highest weight)
  applyMap(raw, PAIN_SCORES[input.primary_pain]  ?? {}, 1.0);

  // 2. Industry bonus
  applyMap(raw, INDUSTRY_BONUSES[input.industry] ?? {}, 0.8);

  // 3. Department bonus
  applyMap(raw, DEPT_BONUSES[input.primary_dept] ?? {}, 0.9);

  // 4. Goal bonus
  applyMap(raw, GOAL_BONUSES[input.primary_goal] ?? {}, 0.6);

  // 5. Tech readiness multiplier (applied after additive scores)
  applyMultiplier(raw, TECH_MULTIPLIERS[input.tech_readiness] ?? {});

  // 6. Urgency multiplier
  applyMultiplier(raw, URGENCY_MULTIPLIERS[input.timeline] ?? {});

  // 7. Sort descending
  const sorted = (Object.entries(raw) as [SolutionSlug, number][])
    .sort((a, b) => b[1] - a[1]);

  // 8. Normalise top score to 1.0
  const max = sorted[0]?.[1] ?? 1;

  return sorted.slice(0, limit).map(([slug, rawScore], idx) => ({
    slug,
    title:    SOLUTION_TITLES[slug],
    score:    max > 0 ? Math.round((rawScore / max) * 100) / 100 : 0,
    priority: idx < 2 ? "high" : idx < 4 ? "medium" : "low",
  }));
}
