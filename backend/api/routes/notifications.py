"""Notifications routes."""

from __future__ import annotations

from typing import TYPE_CHECKING

from fastapi import APIRouter

from lib.supabase import get_supabase

if TYPE_CHECKING:
    from uuid import UUID

    from api.middleware.auth import CurrentUser

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
async def list_notifications(user: CurrentUser) -> list[dict]:
    """Return all notifications for the current user."""
    db = get_supabase()
    result = (
        db.table("notifications")
        .select("*")
        .eq("user_id", user["sub"])
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )
    return result.data


@router.post("/{notification_id}/read")
async def mark_read(notification_id: UUID, user: CurrentUser) -> dict:
    """Mark a notification as read."""
    db = get_supabase()
    db.table("notifications").update({"is_read": True}).eq(
        "id", str(notification_id)
    ).eq("user_id", user["sub"]).execute()
    return {"ok": True}


@router.post("/read-all")
async def mark_all_read(user: CurrentUser) -> dict:
    """Mark all notifications as read for the current user."""
    db = get_supabase()
    db.table("notifications").update({"is_read": True}).eq(
        "user_id", user["sub"]
    ).eq("is_read", False).execute()
    return {"ok": True}
