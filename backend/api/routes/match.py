"""AI matcher route — POST /api/match-solutions."""

from __future__ import annotations

from typing import Annotated

from agents.matcher_agent import MatchResponse, match_solutions
from api.middleware.auth import CurrentUser
from api.middleware.rate_limit import match_limit
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

router = APIRouter(prefix="/match-solutions", tags=["matcher"])


class MatchRequest(BaseModel):
    """Request body for the AI matcher."""

    problem: str = Field(..., min_length=10, max_length=1000)
    lang: str = Field("en", pattern=r"^[a-z]{2}$")


@router.post("", response_model=MatchResponse)
async def match(
    body: MatchRequest,
    _user: CurrentUser,
    # Layer 14 — 5 match requests per minute per user (AI calls are expensive)
    _rl: Annotated[None, Depends(match_limit)],
) -> MatchResponse:
    """Return top-3 solution matches for the given business problem."""
    return await match_solutions(problem=body.problem)
