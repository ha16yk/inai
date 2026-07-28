import { geminiGenerateJSON } from "@/lib/services/gemini.service";

/**
 * Lead qualification scoring.
 *
 * Ported from the retired FastAPI backend (backend/agents/qualification_agent.py).
 * The Python version was written as a 6-turn chatbot, but its only production
 * caller collapsed the form into one synthetic message and took the score from
 * the first reply — so this is a single call, and the `<score>...</score>` tag
 * protocol is replaced by asking for JSON directly.
 */

export interface LeadFields {
  industry?:            string | null;
  company_size?:        string | null;
  budget_range?:        string | null;
  problem_description?: string | null;
  urgency?:             string | null;
  ai_experience?:       string | null;
}

export interface LeadScore {
  /** 1 = not ready, 10 = ready to buy immediately. */
  score:   number;
  summary: string;
}

const SYSTEM_PROMPT = `You are InAi's qualification specialist. You are given a
prospective client's intake form and must score how sales-ready they are.

Weigh: budget, urgency of the stated problem, company size, and how concretely
the problem is described. A vague problem with no budget scores low; a specific
operational problem with a stated budget and a near-term timeline scores high.

Respond with ONLY a JSON object, no prose and no markdown fence:
{"score": <number 1-10>, "summary": "<one sentence, max 200 chars>"}`;

/** Render the intake form the way the Python agent did, so scores stay comparable. */
function describeLead(lead: LeadFields): string {
  return [
    `Company info: industry=${lead.industry || "unknown"},`,
    `size=${lead.company_size || "unknown"},`,
    `budget=${lead.budget_range || "unknown"}.`,
    `Problem: ${lead.problem_description || "not provided"}.`,
    `Timeline: ${lead.urgency || "unknown"}.`,
    `AI experience: ${lead.ai_experience || "unknown"}.`,
  ].join(" ");
}

/**
 * Score a lead. Returns null when scoring is unavailable rather than throwing —
 * callers run this after the lead row is already saved, so a failure here must
 * never turn a captured lead into a lost one.
 */
export async function scoreLead(lead: LeadFields): Promise<LeadScore | null> {
  // gemini.service throws on a missing key; check first so a deployment with no
  // AI credentials still accepts leads.
  if (!process.env.GEMINI_API_KEY) return null;

  try {
    const { data } = await geminiGenerateJSON<Partial<LeadScore>>(describeLead(lead), {
      systemPrompt: SYSTEM_PROMPT,
      temperature:  0.2,
      maxTokens:    256,
    });

    const raw = Number(data?.score);
    if (!Number.isFinite(raw)) return null;

    return {
      score:   Math.min(10, Math.max(1, Math.round(raw))),
      summary: typeof data?.summary === "string" ? data.summary.slice(0, 200) : "",
    };
  } catch {
    return null;
  }
}

/** Lead status implied by a score, matching the retired backend's thresholds. */
export function statusForScore(score: number): "qualified" | "contacted" {
  return score >= 6 ? "qualified" : "contacted";
}

/** A score at or above this triggers the hot-lead alert email. */
export const HOT_LEAD_THRESHOLD = 7;
