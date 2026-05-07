"""Qualification agent — 6-question chatbot that scores a lead 1–10."""

from __future__ import annotations

import anthropic
from pydantic import BaseModel

from lib.config import settings


class QualificationState(BaseModel):
    """Accumulated Q&A context for the qualification conversation."""

    messages: list[dict]
    score: float | None = None
    is_complete: bool = False


_SYSTEM = """\
You are InAi's qualification specialist. Guide potential clients through exactly
6 targeted questions to understand their needs, then produce a lead score.

Questions to cover (ask one per turn, in natural language):
1. What industry is your business in?
2. How many employees does your company have?
3. What is your approximate monthly budget for AI solutions?
4. Describe the main operational problem you want to solve.
5. What tools or software do you currently use?
6. What is your target timeline to implement a solution?

After the 6th answer, respond with a JSON block at the end of your message:
<score>{"score": 7.5, "summary": "..."}</score>

Score 1–10: 1 = not ready, 10 = ready to buy immediately.
Keep your tone professional but warm. Ask only one question at a time.
"""


async def next_message(
    state: QualificationState, user_input: str
) -> QualificationState:
    """Process user input and return updated conversation state."""
    state.messages.append({"role": "user", "content": user_input})

    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    response = await client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=512,
        system=_SYSTEM,
        messages=state.messages,
    )

    assistant_text = response.content[0].text
    state.messages.append({"role": "assistant", "content": assistant_text})

    # Check if score block present
    if "<score>" in assistant_text:
        import json
        import re

        match = re.search(r"<score>(.*?)</score>", assistant_text, re.DOTALL)
        if match:
            data = json.loads(match.group(1))
            state.score = data.get("score")
            state.is_complete = True

    return state
