"""Billing routes — invoice lifecycle + payment proof upload."""

from __future__ import annotations

import logging
import re
from typing import TYPE_CHECKING, Annotated
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator

from api.middleware.rate_limit import billing_limit
from lib.supabase import get_supabase
from services.email_templates import invoice_ready as _invoice_ready_tpl
from services.resend_email import send_email

if TYPE_CHECKING:
    from uuid import UUID

    from api.middleware.auth import AdminUser, CurrentUser

_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/billing", tags=["billing"])

# Layer 10 — Allowed URL schemes for payment proof uploads
_ALLOWED_PROOF_SCHEMES = {"https"}
# Supabase Storage hostname pattern — require proofs to be from your own storage
_SUPABASE_HOST_SUFFIX = ".supabase.co"


@router.get("/invoices")
async def list_invoices(user: CurrentUser) -> list[dict]:
    """Return all invoices for the current client."""
    db = get_supabase()
    result = (
        db.table("invoices")
        .select("*")
        .eq("client_id", user["sub"])
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


@router.post("/invoices/{invoice_id}/approve")
async def approve_invoice(invoice_id: UUID, _admin: AdminUser) -> dict:
    """Admin: approve a draft invoice and notify the client."""
    db = get_supabase()
    result = (
        db.table("invoices")
        .update({"status": "sent"})
        .eq("id", str(invoice_id))
        .eq("status", "draft")
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Invoice not found or not in draft")

    # Email the client that their invoice is ready
    invoice = result.data[0]
    client_result = (
        db.table("profiles")
        .select("full_name")
        .eq("id", str(invoice.get("client_id", "")))
        .maybe_single()
        .execute()
    )
    total = invoice.get("total", 0)
    client_name = (client_result.data or {}).get("full_name", "Client")

    # Fetch client email via Supabase Auth Admin API
    client_email = ""
    try:
        auth_response = db.auth.admin.get_user_by_id(str(invoice.get("client_id", "")))
        client_email = auth_response.user.email or "" if auth_response.user else ""
    except Exception:  # noqa: BLE001
        logger.warning("Could not fetch client email for invoice %s", invoice_id)

    _subject, _html = _invoice_ready_tpl(client_name, int(total), str(invoice_id))
    import asyncio as _asyncio
    _email_task = _asyncio.create_task(
        send_email(to=client_email, subject=_subject, html=_html)
    )
    del _email_task

    return {"status": "sent"}


class PaymentProofBody(BaseModel):
    """Bank transfer proof upload."""

    proof_url: str

    @field_validator("proof_url")
    @classmethod
    def validate_proof_url(cls, v: str) -> str:
        """Layer 10 — Validate that proof_url is a safe HTTPS URL from Supabase Storage.

        Ensures the URL uses HTTPS and is hosted on Supabase Storage.
        """
        try:
            parsed = urlparse(v)
        except Exception as exc:
            msg = "Invalid URL format"
            raise ValueError(msg) from exc

        if parsed.scheme not in _ALLOWED_PROOF_SCHEMES:
            msg = "proof_url must use HTTPS"
            raise ValueError(msg)

        hostname = parsed.hostname or ""
        if not hostname.endswith(_SUPABASE_HOST_SUFFIX):
            msg = "proof_url must be a Supabase Storage URL"
            raise ValueError(msg)

        # Prevent SSRF via path traversal
        if ".." in parsed.path:
            msg = "Invalid URL path"
            raise ValueError(msg)

        return v


@router.post("/invoices/{invoice_id}/proof")
async def upload_proof(
    invoice_id: UUID,
    body: PaymentProofBody,
    user: CurrentUser,
    # Layer 14 — 20 billing actions per hour per user
    _rl: Annotated[None, Depends(billing_limit)],
) -> dict:
    """Client: upload bank transfer proof for an invoice."""
    db = get_supabase()
    # 'pending_review' is now in the DB CHECK constraint (migration 016)
    result = (
        db.table("invoices")
        .update({"payment_proof_url": body.proof_url, "status": "pending_review"})
        .eq("id", str(invoice_id))
        .eq("client_id", user["sub"])
        .execute()
    )
    if not result.data:
        raise HTTPException(status_code=404, detail="Invoice not found")
    return {"status": "proof_uploaded"}


