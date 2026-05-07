"""Background scheduler for periodic agent tasks.

Runs inside the FastAPI process using asyncio. In production you can
replace this with a dedicated Celery beat / cron job / Supabase edge function
if you need multi-replica correctness. For single-instance deployments this
is sufficient.

Schedule:
  - Billing invoices:    1st of each month at 08:00 UTC
  - Sales follow-ups:    Every day at 09:00 UTC
  - Overdue projects:    Every day at 08:30 UTC

Multi-replica safety:
  The billing loop uses a Postgres advisory lock so only one replica
  runs invoice generation per cycle even when scaled horizontally.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime

logger = logging.getLogger(__name__)

# Arbitrary stable integer key for the billing advisory lock.
_BILLING_LOCK_KEY = 20240101


def _seconds_until(hour: int, minute: int = 0) -> float:
    """Seconds until next occurrence of HH:MM UTC."""
    now = datetime.now(UTC)
    target = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if target <= now:
        # Already past today — schedule for tomorrow
        from datetime import timedelta

        target = target + timedelta(days=1)
    return (target - now).total_seconds()


def _try_billing_lock() -> bool:
    """Acquire a session-level Postgres advisory lock (non-blocking).

    Returns True if the lock was acquired (this replica should run billing).
    Returns False if another replica already holds it.
    Uses pg_try_advisory_lock which is non-blocking and auto-released when
    the DB connection closes.
    """
    try:
        from lib.supabase import get_supabase

        db = get_supabase()
        result = db.rpc("pg_try_advisory_lock", {"key": _BILLING_LOCK_KEY}).execute()
    except Exception:  # noqa: BLE001
        # If the lock check itself fails, allow billing to proceed (fail-open)
        # to avoid silently skipping invoice generation.
        logger.warning("Advisory lock check failed — proceeding without lock")
        return True
    else:
        # Supabase RPC returns the boolean result in result.data
        return result.data is True


def _release_billing_lock() -> None:
    """Release the session-level advisory lock."""
    try:
        from lib.supabase import get_supabase

        db = get_supabase()
        db.rpc("pg_advisory_unlock", {"key": _BILLING_LOCK_KEY}).execute()
    except Exception:  # noqa: BLE001
        logger.warning("Failed to release billing advisory lock")


async def _billing_loop() -> None:
    """Generate draft invoices on the 1st of each month at 08:00 UTC.

    Distributed-safe: uses a Postgres advisory lock so only one replica
    runs per cycle in multi-instance deployments.
    """
    from agents.billing_agent import generate_draft_invoices

    while True:
        # Sleep until 08:00 UTC next occurrence
        await asyncio.sleep(_seconds_until(8, 0))
        # Only run on the 1st of the month
        if datetime.now(UTC).day == 1:
            if _try_billing_lock():
                try:
                    ids = await generate_draft_invoices()
                    logger.info("Billing agent created %d draft invoices", len(ids))
                except Exception:
                    logger.exception("Billing agent failed")
                finally:
                    _release_billing_lock()
            else:
                logger.info("Billing lock held by another replica — skipping")
        # Sleep a bit extra to avoid running twice in the same minute
        await asyncio.sleep(70)


async def _follow_up_loop() -> None:
    """Send SMS follow-ups to qualified leads daily at 09:00 UTC."""
    from agents.sales_agent import follow_up_unbooked_leads

    while True:
        await asyncio.sleep(_seconds_until(9, 0))
        try:
            sent = await follow_up_unbooked_leads()
            logger.info("Sales agent sent %d follow-up messages", sent)
        except Exception:
            logger.exception("Sales agent follow-up failed")
        await asyncio.sleep(70)


async def _overdue_loop() -> None:
    """Check for overdue projects daily at 08:30 UTC."""
    from agents.project_manager import check_overdue_projects
    from services.resend_email import send_email

    while True:
        await asyncio.sleep(_seconds_until(8, 30))
        try:
            alerts = await check_overdue_projects()
            if alerts:
                body = "<ul>" + "".join(f"<li>{a}</li>" for a in alerts) + "</ul>"
                await send_email(
                    to="hello@inai.am",
                    subject=f"[InAi] {len(alerts)} overdue project(s) need attention",
                    html=f"<p>The following projects are overdue:</p>{body}",
                )
                logger.info("Overdue check: %d alerts sent", len(alerts))
        except Exception:
            logger.exception("Overdue project check failed")
        await asyncio.sleep(70)


_scheduler_tasks: list[asyncio.Task[None]] = []


def start_scheduler() -> None:
    """Start all background scheduler loops as asyncio tasks."""
    _scheduler_tasks.extend(
        [
            asyncio.create_task(_billing_loop(), name="scheduler:billing"),
            asyncio.create_task(_follow_up_loop(), name="scheduler:follow_up"),
            asyncio.create_task(_overdue_loop(), name="scheduler:overdue"),
        ]
    )
    logger.info("Background scheduler started (billing, follow-up, overdue)")
