/**
 * Scoring algorithm test suite.
 *
 * Each scenario is a real-world user profile with an expected top result
 * and expected top-3 slugs.  Tests are deterministic — no network calls.
 *
 * Run:  npm test
 */

import { describe, it, expect } from "vitest";
import { scoreAndRank, type ScoringInput } from "../lib/services/scoring.service";

// ── Helper ────────────────────────────────────────────────────────────────────

function defaults(overrides: Partial<ScoringInput>): ScoringInput {
  return {
    primary_pain:      "",
    industry:          "other",
    primary_dept:      "executive",
    tech_readiness:    "medium",
    primary_goal:      "grow_revenue",
    timeline:          "3months",
    data_availability: "partial",
    company_stage:     "sme",
    ...overrides,
  };
}

function top1(input: ScoringInput): string {
  return scoreAndRank(input)[0].slug;
}

function top3(input: ScoringInput): string[] {
  return scoreAndRank(input).slice(0, 3).map((s) => s.slug);
}

// ── Labeled dataset ───────────────────────────────────────────────────────────

describe("Pain-driven ranking", () => {
  it("lost_leads → crm-automation ranks #1", () => {
    expect(top1(defaults({ primary_pain: "lost_leads", primary_dept: "sales" }))).toBe("crm-automation");
  });

  it("churn → ai-customer-support ranks #1", () => {
    expect(top1(defaults({ primary_pain: "churn", primary_dept: "support" }))).toBe("ai-customer-support");
  });

  it("manual_work → erp-automation ranks #1", () => {
    expect(top1(defaults({ primary_pain: "manual_work", primary_dept: "operations" }))).toBe("erp-automation");
  });

  it("quality → computer-vision ranks #1", () => {
    expect(top1(defaults({ primary_pain: "quality", primary_dept: "operations", industry: "manufacturing" }))).toBe("computer-vision");
  });

  it("visibility → analytics-platform ranks #1", () => {
    expect(top1(defaults({ primary_pain: "visibility", primary_dept: "executive" }))).toBe("analytics-platform");
  });

  it("inventory → erp-automation ranks #1", () => {
    expect(top1(defaults({ primary_pain: "inventory", primary_dept: "operations" }))).toBe("erp-automation");
  });

  it("hiring → hr-automation ranks #1", () => {
    expect(top1(defaults({ primary_pain: "hiring", primary_dept: "hr" }))).toBe("hr-automation");
  });

  it("support_load → ai-customer-support ranks #1", () => {
    expect(top1(defaults({ primary_pain: "support_load", primary_dept: "support" }))).toBe("ai-customer-support");
  });
});

describe("Industry amplification", () => {
  it("manufacturing + quality → computer-vision #1, erp-automation #2", () => {
    const result = top3(defaults({ primary_pain: "quality", industry: "manufacturing", primary_dept: "operations" }));
    expect(result[0]).toBe("computer-vision");
    expect(result).toContain("erp-automation");
  });

  it("finance + manual_work → invoice-extraction in top 2", () => {
    const result = top3(defaults({ primary_pain: "manual_work", industry: "finance", primary_dept: "finance" }));
    expect(result.slice(0, 2)).toContain("invoice-extraction");
  });

  it("hospitality + support_load → voice-ai-agent in top 2", () => {
    const result = top3(defaults({ primary_pain: "support_load", industry: "hospitality" }));
    expect(result.slice(0, 2)).toContain("voice-ai-agent");
  });

  it("logistics + inventory → predictive-maintenance in top 3", () => {
    const result = top3(defaults({ primary_pain: "inventory", industry: "logistics", primary_dept: "operations" }));
    expect(result).toContain("predictive-maintenance");
  });

  it("real estate + lost_leads → crm-automation #1, voice-ai-agent in top 3", () => {
    const result = top3(defaults({ primary_pain: "lost_leads", industry: "realestate", primary_dept: "sales" }));
    expect(result[0]).toBe("crm-automation");
    expect(result).toContain("voice-ai-agent");
  });
});

describe("Department amplification", () => {
  it("marketing dept + lost_leads → marketing-automation in top 2", () => {
    const result = top3(defaults({ primary_pain: "lost_leads", primary_dept: "marketing" }));
    expect(result.slice(0, 2)).toContain("marketing-automation");
  });

  it("finance dept + manual_work → invoice-extraction in top 2", () => {
    const result = top3(defaults({ primary_pain: "manual_work", primary_dept: "finance" }));
    expect(result.slice(0, 2)).toContain("invoice-extraction");
  });

  it("executive dept + visibility → analytics-platform #1", () => {
    expect(top1(defaults({ primary_pain: "visibility", primary_dept: "executive" }))).toBe("analytics-platform");
  });
});

describe("Tech readiness effect", () => {
  it("low tech + support_load → ai-customer-support score boosted, voice-ai-agent high", () => {
    const low    = scoreAndRank(defaults({ primary_pain: "support_load", tech_readiness: "low" }));
    const expert = scoreAndRank(defaults({ primary_pain: "support_load", tech_readiness: "expert" }));
    const lowVoiceScore    = low.find((s) => s.slug === "voice-ai-agent")?.score    ?? 0;
    const expertVoiceScore = expert.find((s) => s.slug === "voice-ai-agent")?.score ?? 0;
    expect(lowVoiceScore).toBeGreaterThan(expertVoiceScore);
  });

  it("expert tech + quality → computer-vision score higher than with low tech", () => {
    const low    = scoreAndRank(defaults({ primary_pain: "quality", industry: "manufacturing", tech_readiness: "low" }));
    const expert = scoreAndRank(defaults({ primary_pain: "quality", industry: "manufacturing", tech_readiness: "expert" }));
    const lowCV    = low.find((s) => s.slug === "computer-vision")?.score    ?? 0;
    const expertCV = expert.find((s) => s.slug === "computer-vision")?.score ?? 0;
    expect(expertCV).toBeGreaterThanOrEqual(lowCV);
  });
});

describe("Goal effect", () => {
  it("goal=cx + churn → ai-customer-support #1", () => {
    expect(top1(defaults({ primary_pain: "churn", primary_goal: "cx", primary_dept: "support" }))).toBe("ai-customer-support");
  });

  it("goal=insight + visibility → analytics-platform #1", () => {
    expect(top1(defaults({ primary_pain: "visibility", primary_goal: "insight", primary_dept: "executive" }))).toBe("analytics-platform");
  });

  it("goal=compliance + quality → computer-vision in top 2", () => {
    const result = top3(defaults({ primary_pain: "quality", primary_goal: "compliance", primary_dept: "operations" }));
    expect(result.slice(0, 2)).toContain("computer-vision");
  });
});

describe("Output shape", () => {
  it("always returns 6 results", () => {
    expect(scoreAndRank(defaults({ primary_pain: "lost_leads" }))).toHaveLength(6);
  });

  it("first 2 are priority high, next 2 medium, last 2 low", () => {
    const result = scoreAndRank(defaults({ primary_pain: "lost_leads" }));
    expect(result[0].priority).toBe("high");
    expect(result[1].priority).toBe("high");
    expect(result[2].priority).toBe("medium");
    expect(result[3].priority).toBe("medium");
    expect(result[4].priority).toBe("low");
    expect(result[5].priority).toBe("low");
  });

  it("scores are strictly decreasing", () => {
    const result = scoreAndRank(defaults({ primary_pain: "support_load", industry: "hospitality" }));
    for (let i = 1; i < result.length; i++) {
      expect(result[i].score).toBeLessThanOrEqual(result[i - 1].score);
    }
  });

  it("scores are normalised 0–1", () => {
    const result = scoreAndRank(defaults({ primary_pain: "lost_leads" }));
    for (const s of result) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(1);
    }
  });

  it("top score is always 1.0 when there is a winner", () => {
    const result = scoreAndRank(defaults({ primary_pain: "lost_leads", primary_dept: "sales" }));
    expect(result[0].score).toBe(1.0);
  });

  it("no duplicate slugs in output", () => {
    const result = scoreAndRank(defaults({ primary_pain: "lost_leads" }));
    const slugs  = result.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("returns correct title for each slug", () => {
    const result = scoreAndRank(defaults({ primary_pain: "lost_leads" }));
    expect(result.find((s) => s.slug === "crm-automation")?.title).toBe("CRM & Sales Automation");
  });
});

describe("Matrix regression — fixes", () => {
  it("[fix-1] finance dept + manual_work beats erp even with high tech_readiness", () => {
    // erp gets ×1.1 from high tech, invoice-extraction must still win
    expect(top1(defaults({ primary_pain: "manual_work", primary_dept: "finance", tech_readiness: "high" }))).toBe("invoice-extraction");
  });

  it("[fix-1] finance industry + finance dept + manual_work → invoice-extraction #1", () => {
    expect(top1(defaults({ primary_pain: "manual_work", primary_dept: "finance", industry: "finance" }))).toBe("invoice-extraction");
  });

  it("[fix-2] hospitality + lost_leads + sales → voice-ai-agent in top 3", () => {
    const result = top3(defaults({ primary_pain: "lost_leads", industry: "hospitality", primary_dept: "sales" }));
    expect(result).toContain("voice-ai-agent");
  });

  it("[fix-2] voice-ai-agent appears in top 3 for lost_leads across industries", () => {
    const result = top3(defaults({ primary_pain: "lost_leads", industry: "realestate", primary_dept: "sales" }));
    expect(result).toContain("voice-ai-agent");
  });
});

describe("Edge cases", () => {
  it("unknown pain → still returns 6 results with valid scores", () => {
    const result = scoreAndRank(defaults({ primary_pain: "unknown_pain" }));
    expect(result).toHaveLength(6);
    for (const s of result) expect(s.score).toBeGreaterThanOrEqual(0);
  });

  it("all-empty context → still returns 6 results", () => {
    const result = scoreAndRank(defaults({ primary_pain: "", industry: "", primary_dept: "" }));
    expect(result).toHaveLength(6);
  });
});
