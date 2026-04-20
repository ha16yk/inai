/**
 * POST /api/discover/feedback
 * Records a user interaction with a recommendation (view, book demo, dismiss).
 * Feeds the self-learning pattern aggregation in discover_patterns.
 */

import { NextRequest, NextResponse } from "next/server";
import { recordFeedback, type FeedbackAction } from "@/lib/services/discover-learning.service";

const VALID_ACTIONS: FeedbackAction[] = ["view_solution", "book_demo", "dismiss"];

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { session_id, solution_slug, action, rank_position, industry, primary_pain, company_stage } = body;

  if (
    typeof session_id    !== "string" || !session_id    ||
    typeof solution_slug !== "string" || !solution_slug ||
    typeof action        !== "string" || !VALID_ACTIONS.includes(action as FeedbackAction)
  ) {
    return NextResponse.json({ error: "Missing or invalid fields" }, { status: 400 });
  }

  try {
    await recordFeedback(
      session_id,
      solution_slug,
      action as FeedbackAction,
      typeof rank_position === "number" ? rank_position : 0,
      {
        industry:      typeof industry      === "string" ? industry      : "",
        primary_pain:  typeof primary_pain  === "string" ? primary_pain  : "",
        company_stage: typeof company_stage === "string" ? company_stage : "",
      },
    );
  } catch (err) {
    console.error("[discover/feedback] recordFeedback failed:", err);
    // Non-critical — don't surface to client
  }

  return NextResponse.json({ ok: true });
}
