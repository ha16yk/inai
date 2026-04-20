/**
 * Labeled training dataset for the solution scoring algorithm.
 *
 * Each entry is a real-world user profile with expert-curated expected outputs.
 * Used to:
 *   - Validate scoring matrix correctness
 *   - Detect regressions when weights are adjusted
 *   - Guide future weight tuning (if a test fails, adjust the matrix, not the test)
 */

import type { ScoringInput } from "../lib/services/scoring.service";

export interface TrainingExample {
  id:          string;
  description: string;
  input:       ScoringInput;
  expected: {
    /** Must be the #1 result */
    top1?:          string;
    /** All slugs listed must appear in the top-3 */
    top3_contains?: string[];
    /** Must NOT appear in top-3 */
    top3_excludes?: string[];
  };
}

export const DATASET: TrainingExample[] = [
  // ── Retail ──────────────────────────────────────────────────────────────────
  {
    id: "retail-01",
    description: "Retail startup losing leads through slow follow-up",
    input: { primary_pain: "lost_leads", industry: "retail", primary_dept: "sales", tech_readiness: "low", primary_goal: "grow_revenue", timeline: "3months", data_availability: "analog", company_stage: "startup" },
    expected: { top1: "crm-automation", top3_contains: ["crm-automation", "marketing-automation"] },
  },

  // ── Healthcare ───────────────────────────────────────────────────────────────
  {
    id: "health-01",
    description: "Healthcare clinic can't keep up with hiring nurses",
    input: { primary_pain: "hiring", industry: "healthcare", primary_dept: "hr", tech_readiness: "low", primary_goal: "scale", timeline: "3months", data_availability: "analog", company_stage: "sme" },
    expected: { top1: "hr-automation" },
  },

  // ── Manufacturing ─────────────────────────────────────────────────────────────
  {
    id: "mfg-01",
    description: "Manufacturer losing revenue from defects slipping through QC",
    input: { primary_pain: "quality", industry: "manufacturing", primary_dept: "operations", tech_readiness: "expert", primary_goal: "compliance", timeline: "6months", data_availability: "good", company_stage: "enterprise" },
    expected: { top1: "computer-vision", top3_contains: ["predictive-maintenance", "erp-automation"] },
  },

  // ── Finance / Banking ────────────────────────────────────────────────────────
  {
    id: "fin-01",
    description: "Finance team drowning in manual invoice processing",
    input: { primary_pain: "manual_work", industry: "finance", primary_dept: "finance", tech_readiness: "medium", primary_goal: "cut_costs", timeline: "asap", data_availability: "siloed", company_stage: "sme" },
    expected: { top1: "invoice-extraction", top3_contains: ["erp-automation"] },
  },

  // ── Logistics ─────────────────────────────────────────────────────────────────
  {
    id: "log-01",
    description: "Logistics company losing money from inventory stockouts",
    input: { primary_pain: "inventory", industry: "logistics", primary_dept: "operations", tech_readiness: "medium", primary_goal: "cut_costs", timeline: "3months", data_availability: "siloed", company_stage: "midmarket" },
    expected: { top1: "erp-automation", top3_contains: ["predictive-maintenance"] },
  },

  // ── Technology / SaaS ─────────────────────────────────────────────────────────
  {
    id: "tech-01",
    description: "SaaS startup with high churn, support team overwhelmed",
    input: { primary_pain: "churn", industry: "tech", primary_dept: "support", tech_readiness: "high", primary_goal: "cx", timeline: "asap", data_availability: "partial", company_stage: "sme" },
    expected: { top1: "ai-customer-support" },
  },

  // ── Real Estate ───────────────────────────────────────────────────────────────
  {
    id: "re-01",
    description: "Real estate agency losing leads from slow agent follow-up",
    input: { primary_pain: "lost_leads", industry: "realestate", primary_dept: "sales", tech_readiness: "medium", primary_goal: "grow_revenue", timeline: "asap", data_availability: "analog", company_stage: "sme" },
    expected: { top1: "crm-automation", top3_contains: ["voice-ai-agent"] },
  },

  // ── Hospitality ───────────────────────────────────────────────────────────────
  {
    id: "hosp-01",
    description: "Hotel with support team overwhelmed by guest inquiries",
    input: { primary_pain: "support_load", industry: "hospitality", primary_dept: "support", tech_readiness: "low", primary_goal: "cx", timeline: "asap", data_availability: "partial", company_stage: "sme" },
    expected: { top1: "ai-customer-support", top3_contains: ["voice-ai-agent"] },
  },

  // ── Education ─────────────────────────────────────────────────────────────────
  {
    id: "edu-01",
    description: "Education company overwhelmed with student support queries",
    input: { primary_pain: "support_load", industry: "education", primary_dept: "support", tech_readiness: "medium", primary_goal: "cx", timeline: "3months", data_availability: "partial", company_stage: "sme" },
    expected: { top1: "ai-customer-support" },
  },

  // ── Cross-industry edge cases ─────────────────────────────────────────────────
  {
    id: "cross-01",
    description: "Non-technical SME with inbound call support issues (low tech)",
    input: { primary_pain: "support_load", industry: "other", primary_dept: "support", tech_readiness: "low", primary_goal: "cx", timeline: "asap", data_availability: "analog", company_stage: "sme" },
    expected: { top3_contains: ["ai-customer-support", "voice-ai-agent"] },
  },
];
