"""Support agent — handles client chat messages, escalates when needed."""

from __future__ import annotations

import anthropic
from pydantic import BaseModel

from lib.config import settings
from lib.supabase import get_supabase


class SupportResponse(BaseModel):
    """Agent reply with optional escalation flag."""

    message: str
    should_escalate: bool = False
    escalation_reason: str | None = None


_SYSTEM = """\
You are the InAi support assistant. You help clients with:
- Questions about their active projects and timelines
- Understanding their invoices and billing
- Technical questions about deployed AI solutions
- General platform navigation

Tone: professional, concise, empathetic.

If a client expresses frustration, anger, or a complex legal/financial issue,
end your response with: <escalate>reason here</escalate>

Otherwise respond helpfully in 2–4 sentences max.
"""


async def handle_message(
    client_id: str,
    message: str,
    history: list[dict],
) -> SupportResponse:
    """Generate a support response for a client message."""
    db = get_supabase()

    # Fetch client context
    project_result = (
        db.table("projects")
        .select("solution_name, stage")
        .eq("client_id", client_id)
        .limit(3)
        .execute()
    )

    context = ""
    if project_result.data:
        projects_summary = ", ".join(
            f"{p['solution_name']} ({p['stage']})" for p in project_result.data
        )
        context = f"\nClient's active projects: {projects_summary}"

    system = _SYSTEM + context
    messages = [*history, {"role": "user", "content": message}]

    ai_client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    response = await ai_client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=512,
        system=system,
        messages=messages,
    )

    text = response.content[0].text

    should_escalate = False
    escalation_reason = None

    if "<escalate>" in text:
        import re

        match = re.search(r"<escalate>(.*?)</escalate>", text, re.DOTALL)
        if match:
            escalation_reason = match.group(1).strip()
            should_escalate = True
        text = re.sub(r"<escalate>.*?</escalate>", "", text, flags=re.DOTALL).strip()

    return SupportResponse(
        message=text,
        should_escalate=should_escalate,
        escalation_reason=escalation_reason,
    )
