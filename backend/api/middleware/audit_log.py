"""Security audit log helpers.

Layer 16: Append-only log of sensitive security events.
All writes use the service role key so RLS cannot suppress them.
"""

from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def log_event(  # noqa: PLR0913
    event_type: str,
    actor_id: str | None = None,
    actor_ip: str | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    detail: dict | None = None,
) -> None:
    """Insert a row into security_audit_log (best-effort; never raises).

    Import lazily to avoid circular imports with get_supabase.
    """
    try:
        from lib.supabase import get_supabase

        db = get_supabase()
        db.table("security_audit_log").insert(
            {
                "event_type": event_type,
                "actor_id": actor_id,
                "actor_ip": actor_ip,
                "target_type": target_type,
                "target_id": target_id,
                "detail": detail or {},
            }
        ).execute()
    except Exception:
        # Audit log failure must never break the primary request
        logger.exception("Failed to write audit log event: %s", event_type)
