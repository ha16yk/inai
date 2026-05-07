"""Projects routes — client project tracker."""

from __future__ import annotations

from typing import TYPE_CHECKING, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr, Field, field_validator

from agents.project_manager import notify_stage_change
from lib.supabase import get_supabase

if TYPE_CHECKING:
    from uuid import UUID

    from api.middleware.auth import AdminUser, CurrentUser

router = APIRouter(prefix="/projects", tags=["projects"])

# Layer 20 — Allowed project stages (Literal rejects unknown values at parse time)
_ProjectStage = Literal[
    "discovery",
    "proposal",
    "development",
    "testing",
    "client_review",
    "live",
    "maintenance",
    "cancelled",
]


@router.get("")
async def list_projects(user: CurrentUser) -> list[dict]:
    """Return the current client's projects."""
    db = get_supabase()
    result = (
        db.table("projects")
        .select("*")
        .eq("client_id", user["sub"])
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


@router.get("/{project_id}")
async def get_project(project_id: UUID, user: CurrentUser) -> dict:
    """Return a single project (client must own it)."""
    db = get_supabase()
    result = (
        db.table("projects")
        .select("*")
        .eq("id", str(project_id))
        .eq("client_id", user["sub"])
        .maybe_single()
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Project not found")
    return result.data


class StageUpdate(BaseModel):
    """Admin stage change payload.

    Layer 20: stage is a strict Literal so typos or unknown values are
    rejected before any DB write.  email is validated as a proper address.
    """

    stage: _ProjectStage
    client_email: EmailStr
    client_phone: str | None = Field(None, max_length=30)


@router.patch("/{project_id}/stage")
async def update_stage(
    project_id: UUID,
    body: StageUpdate,
    _admin: AdminUser,
) -> dict:
    """Admin: advance a project to a new stage and notify the client."""
    db = get_supabase()
    from datetime import UTC, datetime

    result = (
        db.table("projects")
        .update(
            {
                "stage": body.stage,
                "stage_updated_at": datetime.now(UTC).isoformat(),
            }
        )
        .eq("id", str(project_id))
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Project not found")

    await notify_stage_change(
        project_id=str(project_id),
        new_stage=body.stage,
        client_email=str(body.client_email),
        client_phone=body.client_phone,
    )
    return {"stage": body.stage}


class ApprovalBody(BaseModel):
    """Client approval/rejection at client_review stage.

    Layer 21: feedback is length-bounded so clients cannot store multi-MB
    strings or craft oversized payloads.
    """

    approved: bool
    feedback: str | None = Field(None, max_length=2000)

    @field_validator("feedback", mode="before")
    @classmethod
    def strip_feedback(cls, v: str | None) -> str | None:
        """Strip leading/trailing whitespace from feedback."""
        return v.strip() if isinstance(v, str) else v


@router.post("/{project_id}/approve")
async def approve_project(
    project_id: UUID,
    body: ApprovalBody,
    user: CurrentUser,
) -> dict:
    """Client: approve or reject a project at the client_review stage."""
    db = get_supabase()
    new_stage = "live" if body.approved else "development"
    result = (
        db.table("projects")
        .update({"stage": new_stage, "client_feedback": body.feedback})
        .eq("id", str(project_id))
        .eq("client_id", user["sub"])
        .eq("stage", "client_review")
        .execute()
    )
    if not result.data:
        raise HTTPException(
            status_code=400, detail="Project not in client_review stage"
        )
    return {"stage": new_stage}
