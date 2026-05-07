"""Resend email service wrapper."""

from __future__ import annotations

import httpx

from lib.config import settings


async def send_email(
    to: str,
    subject: str,
    html: str,
    from_address: str | None = None,
) -> bool:
    """Send a transactional email via Resend. Returns True on success."""
    if not settings.resend_api_key:
        return False

    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            json={
                "from": from_address or settings.resend_from_email,
                "to": [to],
                "subject": subject,
                "html": html,
            },
        )
    return response.status_code == 200
