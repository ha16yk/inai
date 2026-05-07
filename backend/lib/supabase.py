"""Supabase service-role client for backend use.

Layer 32 — Uses env vars directly so the module can be imported before
settings are fully initialised, and to keep it independent of config.py.
SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL are both supported.
"""

from __future__ import annotations

import os

from supabase import Client, create_client


def get_supabase() -> Client:
    """Return a Supabase client using the service role key.

    Supports both SUPABASE_URL and NEXT_PUBLIC_SUPABASE_URL so this works
    regardless of which env var the deployment sets.
    """
    url = (
        os.environ.get("SUPABASE_URL")
        or os.environ.get("NEXT_PUBLIC_SUPABASE_URL")
        or ""
    )
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not url or not key:
        msg = (
            "SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and "
            "SUPABASE_SERVICE_ROLE_KEY must be set"
        )
        raise RuntimeError(
            msg
        )
    return create_client(url, key)
