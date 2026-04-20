"""Billing agent — calculates monthly invoices from api_usage table."""

from __future__ import annotations

from datetime import UTC, datetime


def _month_range() -> tuple[str, str]:
    """Return (start, end) of the *previous* month as ISO strings.

    Billing runs on the 1st, so it should cover the month that just ended.
    """
    now = datetime.now(UTC)
    # First day of current month = end of billing period (exclusive upper bound)
    end = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    # First day of previous month = start of billing period
    if end.month == 1:
        start = end.replace(year=end.year - 1, month=12)
    else:
        start = end.replace(month=end.month - 1)
    return start.isoformat(), end.isoformat()


async def generate_draft_invoices() -> list[str]:
    """Create draft invoices for all active clients for the current billing cycle."""
    from lib.supabase import get_supabase

    db = get_supabase()
    start, end = _month_range()

    # Sum api_usage per client for the period
    usage_result = (
        db.table("api_usage")
        .select("client_id, cost_amd.sum()")
        .gte("created_at", start)
        .lt("created_at", end)
        .execute()
    )

    created_ids: list[str] = []
    for row in usage_result.data:
        client_id = row["client_id"]
        usage_total = row.get("sum") or 0

        # Fetch client's active solutions for maintenance fee
        proj_result = (
            db.table("projects")
            .select("id")
            .eq("client_id", client_id)
            .eq("stage", "maintenance")
            .execute()
        )
        maintenance_fee = len(proj_result.data) * 15000  # 15,000 AMD per live solution

        total = int(usage_total) + maintenance_fee
        if total <= 0:
            continue

        invoice = (
            db.table("invoices")
            .insert(
                {
                    "client_id": client_id,
                    "period_start": start,
                    "period_end": end,
                    "subtotal_amd": total,
                    "total_amd": total,
                    "status": "draft",
                    "line_items": [
                        {"description": "API usage", "amount_amd": int(usage_total)},
                        {
                            "description": "Maintenance fee",
                            "amount_amd": maintenance_fee,
                        },
                    ],
                }
            )
            .execute()
        )
        created_ids.append(invoice.data[0]["id"])

    return created_ids
