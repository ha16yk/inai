"""Chat routes — client support messages via AI agent."""

from __future__ import annotations

from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, field_validator

from agents.support_agent import SupportResponse, handle_message
from api.middleware.rate_limit import chat_limit
from lib.supabase import get_supabase

if TYPE_CHECKING:
    from api.middleware.auth import CurrentUser

router = APIRouter(prefix="/chat", tags=["chat"])

_MAX_MESSAGE_LEN = 2000
_MAX_HISTORY_ITEMS = 20


class ChatRequest(BaseModel):
    """Incoming client message."""

    message: str
    history: list[dict] = []

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        """Strip and length-check the message field."""
        v = v.strip()
        if not v:
            msg = "message cannot be empty"
            raise ValueError(msg)
        if len(v) > _MAX_MESSAGE_LEN:
            msg = f"message exceeds {_MAX_MESSAGE_LEN} characters"
            raise ValueError(msg)
        return v

    @field_validator("history")
    @classmethod
    def validate_history(cls, v: list[dict]) -> list[dict]:
        """Cap history length to prevent prompt-injection via oversized payloads."""
        # Cap history to avoid prompt injection via huge history payloads
        return v[-_MAX_HISTORY_ITEMS:] if len(v) > _MAX_HISTORY_ITEMS else v


@router.post("/message", response_model=SupportResponse)
async def send_message(
    body: ChatRequest,
    user: CurrentUser,
    # Layer 14 — 10 messages per minute per user (Anthropic calls are expensive)
    _rl: Annotated[None, Depends(chat_limit)],
) -> SupportResponse:
    """Process a client support message through the AI support agent."""
    client_id: str = user["sub"]
    db = get_supabase()

    # Fetch recent message history from DB to supplement client-provided history
    history_result = (
        db.table("support_messages")
        .select("role, content")
        .eq("client_id", client_id)
        .order("created_at", desc=True)
        .limit(10)
        .execute()
    )
    db_history = [
        {
            "role": "user" if m["role"] == "client" else "assistant",
            "content": m["content"],
        }
        for m in reversed(history_result.data or [])
    ]

    # Always prefer server-side history to prevent client-side prompt injection
    merged_history = db_history

    response = await handle_message(
        client_id=client_id,
        message=body.message,
        history=merged_history,
    )

    insert_result = (
        db.table("support_messages")
        .insert(
            [
                {"client_id": client_id, "role": "client", "content": body.message},
                {"client_id": client_id, "role": "agent", "content": response.message},
            ]
        )
        .execute()
    )

    if not insert_result.data:
        import logging

        logging.getLogger(__name__).warning(
            "Failed to persist support messages for client %s", client_id
        )

    return response


@router.get("/messages")
async def get_messages(user: CurrentUser) -> list[dict]:
    """Return the caller's support message history (newest-first, last 100)."""
    client_id: str = user["sub"]
    db = get_supabase()
    result = (
        db.table("support_messages")
        .select("id, role, content, is_read, created_at")
        .eq("client_id", client_id)
        .order("created_at", desc=False)
        .limit(100)
        .execute()
    )
    return result.data or []
