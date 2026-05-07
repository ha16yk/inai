"""Leads routes — internal trigger endpoint for qualification pipeline."""

from __future__ import annotations

import asyncio
import hmac
import logging
from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Header, HTTPException, status

from agents.qualification_agent import QualificationState, next_message
from lib.config import settings
from lib.supabase import get_supabase
from services.email_templates import hot_lead_alert as _hot_lead_tpl
from services.resend_email import send_email

if TYPE_CHECKING:
    from uuid import UUID

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/leads", tags=["leads"])


def _verify_internal_token(token: str) -> bool:
    """Constant-time compare against the configured internal token.

    Layer 19 — Fail-closed in all cases:
      - No token provided → reject
      - Production with no INTERNAL_TOKEN configured → reject and log critical
      - Token mismatch → reject (constant-time compare)
    """
    expected = settings.internal_token
    if not expected:
        if settings.app_env != "development":
            # Staging and production must always have INTERNAL_TOKEN set.
            # Earlier this branch fell open for any non-production env, which
            # exposed /leads/qualify/* in staging. Now strictly dev-only.
            logger.critical(
                "INTERNAL_TOKEN is not set (env=%s)! "
                "All /leads/qualify/* calls are being blocked. "
                "Set INTERNAL_TOKEN env var immediately.",
                settings.app_env,
            )
            return False
        # Local development with no token configured — allow.
        return True
    if not token:
        return False
    return hmac.compare_digest(expected, token)


async def _run_qualification(lead_id: str, lead_name: str, lead_email: str) -> None:
    """Run the qualification agent for a new lead and persist the score.

    Runs as a background task so the lead form POST returns immediately.
    Synthesises the form data into a single message so the agent scores
    immediately without requiring back-and-forth.
    """
    db = get_supabase()

    result = (
        db.table("leads")
        .select(
            "industry, company_size, budget_range, "
            "problem_description, urgency, ai_experience"
        )
        .eq("id", lead_id)
        .maybe_single()
        .execute()
    )
    if not result.data:
        return

    lead = result.data
    initial = (
        f"Company info: industry={lead.get('industry') or 'unknown'}, "
        f"size={lead.get('company_size') or 'unknown'}, "
        f"budget={lead.get('budget_range') or 'unknown'}. "
        f"Problem: {lead.get('problem_description') or 'not provided'}. "
        f"Timeline: {lead.get('urgency') or 'unknown'}. "
        f"AI experience: {lead.get('ai_experience') or 'unknown'}."
    )

    try:
        state = QualificationState(messages=[])
        state = await next_message(state, initial)

        if state.is_complete and state.score is not None:
            score = round(state.score)
            new_status = "qualified" if score >= 6 else "contacted"
            db.table("leads").update(
                {
                    "qualification_score": score,
                    "status": new_status,
                }
            ).eq("id", lead_id).execute()
            logger.info(
                "Lead %s qualified: score=%s status=%s",
                lead_id,
                score,
                new_status,
            )

            if score >= 7:
                _subject, _html = _hot_lead_tpl(
                    lead_name,
                    lead_email,
                    score,
                    lead.get("problem_description") or "",
                )
                await send_email(to="hello@inai.am", subject=_subject, html=_html)
    except Exception:
        logger.exception("Qualification failed for lead %s", lead_id)


@router.post("/qualify/{lead_id}")
async def trigger_qualification(
    lead_id: UUID,
    x_internal_token: Annotated[str, Header(alias="X-Internal-Token")] = "",
) -> dict:
    """Internal: trigger qualification for a lead.

    Called server-to-server by the Next.js API after a lead insert.
    Requires the X-Internal-Token header to match INTERNAL_TOKEN env var.
    """
    if not _verify_internal_token(x_internal_token):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal token",
        )

    lead_id_str = str(lead_id)
    db = get_supabase()
    result = (
        db.table("leads")
        .select("id, full_name, email")
        .eq("id", lead_id_str)
        .maybe_single()
        .execute()
    )
    if not result.data:
        return {"ok": False, "reason": "lead not found"}

    lead = result.data
    _qual_task = asyncio.create_task(
        _run_qualification(
            lead_id_str, lead.get("full_name", ""), lead.get("email", "")
        )
    )
    del _qual_task
    return {"ok": True}
