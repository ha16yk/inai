"""AI matcher agent — maps a business problem description to catalog solutions."""

from __future__ import annotations

import json

import anthropic
from pydantic import BaseModel

from lib.config import settings
from lib.supabase import get_supabase


class MatchResult(BaseModel):
    """A single matched solution with relevance score."""

    slug: str
    title: str
    category: str
    score: float
    explanation: str


class MatchResponse(BaseModel):
    """Top-3 AI matcher results."""

    matches: list[MatchResult]
    summary: str


_SYSTEM = """\
You are the InAi solution matcher. Given a business problem description you return
the top 3 matching AI solutions from the provided catalog as structured JSON.

Rules:
- Return exactly 3 matches, ranked by relevance (best first).
- score is 0.0–1.0 (1.0 = perfect fit).
- explanation is 1–2 sentences addressed directly to the business owner.
- Respond ONLY with valid JSON — no prose, no markdown fences.

JSON schema:
{
  "matches": [
    {"slug": "...", "title": "...", "category": "...",
     "score": 0.95, "explanation": "..."}
  ],
  "summary": "One sentence overview of the recommendation."
}
"""


async def match_solutions(problem: str) -> MatchResponse:
    """Run Claude to match a business problem to the top 3 solutions."""
    db = get_supabase()
    result = (
        db.table("solutions")
        .select("slug, title_en, category, short_desc_en")
        .eq("is_published", value=True)
        .execute()
    )

    catalog = "\n".join(
        f"- {r['slug']} | {r['title_en']} | {r['category']} | {r['short_desc_en']}"
        for r in result.data
    )

    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    response = await client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=1024,
        system=_SYSTEM,
        messages=[
            {
                "role": "user",
                "content": f"Business problem: {problem}\n\nCatalog:\n{catalog}",
            }
        ],
    )

    raw = response.content[0].text.strip()
    return MatchResponse.model_validate(json.loads(raw))
