"""Sales agent — follows up on qualified leads who haven't booked."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from lib.supabase import get_supabase
from services.twilio_sms import send_sms


async def follow_up_unbooked_leads() -> int:
    """Send up to 2 SMS follow-ups to qualified leads inactive for 24h."""
    db = get_supabase()
    cutoff = (datetime.now(UTC) - timedelta(hours=24)).isoformat()

    result = (
        db.table("leads")
        .select("id, name, phone, qualification_score, follow_up_count")
        .gte("qualification_score", 6)
        .lt("created_at", cutoff)
        .eq("status", "qualified")
        .lt("follow_up_count", 2)
        .execute()
    )

    sent = 0
    for lead in result.data:
        if not lead.get("phone"):
            continue

        count = lead.get("follow_up_count", 0)
        if count == 0:
            msg = (
                f"Hi {lead['name']}, this is InAi. "
                "Ready to move forward with your AI solution? "
                "Book a free demo at inai.am/book-demo"
            )
        else:
            msg = (
                f"Hi {lead['name']}, just a quick reminder from InAi. "
                "We'd love to show you what we can build for you. "
                "Reply STOP to opt out."
            )

        await send_sms(to=lead["phone"], body=msg)

        db.table("leads").update({"follow_up_count": count + 1}).eq(
            "id", lead["id"]
        ).execute()

        sent += 1

    return sent
