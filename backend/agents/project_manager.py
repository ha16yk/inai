"""Project manager agent — monitors projects, sends stage-change notifications."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from lib.supabase import get_supabase
from services.resend_email import send_email
from services.twilio_sms import send_sms


async def check_overdue_projects() -> list[str]:
    """Alert admin for projects overdue in the current stage (> 14 days)."""
    db = get_supabase()
    cutoff = (datetime.now(UTC) - timedelta(days=14)).isoformat()

    result = (
        db.table("projects")
        .select("id, name, stage, stage_updated_at, client_id")
        .lt("stage_updated_at", cutoff)
        .not_.in_("stage", ["live", "maintenance"])
        .execute()
    )

    alerts: list[str] = []
    for project in result.data:
        msg = (
            f"[InAi] Project '{project['name']}' has been in stage "
            f"'{project['stage']}' for over 14 days."
        )
        alerts.append(msg)

    return alerts


async def notify_stage_change(
    project_id: str,  # noqa: ARG001
    new_stage: str,
    client_email: str,
    client_phone: str | None,
) -> None:
    """Notify a client when their project advances to a new stage."""
    stage_labels = {
        "development": "Development",
        "testing": "Testing & QA",
        "client_review": "Client Review - your approval is needed",
        "live": "Live",
        "maintenance": "Maintenance",
    }
    label = stage_labels.get(new_stage, new_stage.replace("_", " ").title())

    subject = f"Your InAi project has advanced: {label}"
    body = (
        f"Great news! Your project has moved to the <strong>{label}</strong> stage.\n\n"
        "Log in to your dashboard to view the latest updates."
    )

    await send_email(to=client_email, subject=subject, html=body)

    if client_phone:
        await send_sms(
            to=client_phone,
            body=f"[InAi] Your project stage: {label}. Log in at inai.am/dashboard",
        )
