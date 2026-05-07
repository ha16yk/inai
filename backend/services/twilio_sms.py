"""Twilio SMS service wrapper."""

from __future__ import annotations

import httpx

from lib.config import settings


async def send_sms(to: str, body: str) -> bool:
    """Send an SMS via Twilio REST API. Returns True on success."""
    if not settings.twilio_account_sid or not settings.twilio_auth_token:
        return False

    url = (
        f"https://api.twilio.com/2010-04-01/Accounts/"
        f"{settings.twilio_account_sid}/Messages.json"
    )
    async with httpx.AsyncClient() as client:
        response = await client.post(
            url,
            auth=(settings.twilio_account_sid, settings.twilio_auth_token),
            data={"From": settings.twilio_from_number, "To": to, "Body": body},
        )
    return response.status_code in (200, 201)
