"""Clients routes — admin client management + lead pipeline."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

from lib.supabase import get_supabase

if TYPE_CHECKING:
    from uuid import UUID

    from api.middleware.auth import AdminUser, CurrentUser

router = APIRouter(prefix="/clients", tags=["clients"])

# Layer 19 — Phone number pattern (E.164 compatible)
_PHONE_RE = re.compile(r"^\+?[0-9\s\-().]{7,30}$")


@router.get("/me")
async def get_profile(user: CurrentUser) -> dict:
    """Return the current user's profile."""
    db = get_supabase()
    result = (
        db.table("profiles")
        .select("*")
        .eq("id", user["sub"])
        .maybe_single()
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    return result.data


class ProfileUpdate(BaseModel):
    """Updateable profile fields.

    Layer 19: Each string field is length-bounded and stripped.
    Phone has a regex format check.  No field allows HTML/script injection
    because values are never rendered as raw HTML — but bounds stop DB bloat.
    """

    full_name: str | None = Field(None, min_length=1, max_length=120)
    company_name: str | None = Field(None, min_length=1, max_length=120)
    industry: str | None = Field(None, min_length=1, max_length=80)
    company_size: str | None = Field(None, min_length=1, max_length=30)
    phone: str | None = Field(None, min_length=7, max_length=30)

    @field_validator(
        "full_name", "company_name", "industry", "company_size", mode="before"
    )
    @classmethod
    def strip_and_check(cls, v: str | None) -> str | None:
        """Strip whitespace and convert blank strings to None."""
        if v is None:
            return v
        v = v.strip()
        return v or None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str | None) -> str | None:
        """Validate phone number format against E.164-compatible pattern."""
        if v is None:
            return v
        v = v.strip()
        if v and not _PHONE_RE.match(v):
            msg = "Invalid phone number format"
            raise ValueError(msg)
        return v


@router.patch("/me")
async def update_profile(body: ProfileUpdate, user: CurrentUser) -> dict:
    """Update the current user's profile."""
    db = get_supabase()
    updates = body.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    result = (
        db.table("profiles").update(updates).eq("id", user["sub"]).execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    return result.data[0]


@router.get("")
async def list_clients(_admin: AdminUser) -> list[dict]:
    """Admin: list all client profiles."""
    db = get_supabase()
    result = (
        db.table("profiles")
        .select("*")
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


@router.get("/leads")
async def list_leads(_admin: AdminUser) -> list[dict]:
    """Admin: list all leads."""
    db = get_supabase()
    result = (
        db.table("leads")
        .select("*")
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


class LeadStatusUpdate(BaseModel):
    """Lead status update.

    Layer 6 — status is a Literal type; Pydantic rejects any value
    not in this exact set before the handler even runs.
    """

    status: Literal["new", "contacted", "qualified", "converted", "rejected"]


@router.patch("/leads/{lead_id}/status")
async def update_lead_status(
    lead_id: UUID,
    body: LeadStatusUpdate,
    _admin: AdminUser,
) -> dict:
    """Admin: update a lead's pipeline status."""
    db = get_supabase()
    result = (
        db.table("leads")
        .update({"status": body.status})
        .eq("id", str(lead_id))
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Lead not found")
    return result.data[0]
