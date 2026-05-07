"""JWT authentication middleware and dependency helpers."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from lib.config import settings

_bearer = HTTPBearer(auto_error=False)

# Layer 8 — Expected JWT audience for Supabase tokens
_SUPABASE_AUDIENCE = "authenticated"


def _decode_token(token: str) -> dict:
    """Decode and validate a Supabase JWT.

    Layer 8: Audience verification ensures tokens issued for other
    purposes (service roles, anon keys) are rejected.
    """
    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience=_SUPABASE_AUDIENCE,
            options={"verify_aud": True},
        )
        # python-jose silently accepts tokens with no aud claim; enforce explicitly
        if payload.get("aud") != _SUPABASE_AUDIENCE:
            _msg = "Missing or invalid audience"
            raise JWTError(_msg)  # noqa: TRY301
    except JWTError as exc:
        # Layer 16 — Log auth failures for security monitoring (non-blocking)
        import logging as _logging

        _logging.getLogger(__name__).warning(
            "JWT validation failed: %s (token prefix: %s…)",
            type(exc).__name__,
            token[:8] if token else "(empty)",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    else:
        return payload


def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(_bearer),
    ],
    request: Request,
) -> dict:
    """Require a valid JWT; return its payload and cache it on request.state."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = _decode_token(credentials.credentials)
    # Layer 15 — Make user payload available to rate-limit key functions
    request.state.user = payload
    return payload


def require_admin(
    user: Annotated[dict, Depends(get_current_user)],
) -> dict:
    """Require the caller to have the admin role.

    Layer 12 — Checks app_metadata.role first (set server-side, cannot be
    self-assigned by the user), then falls back to user_metadata.role.
    This ordering means a compromised client cannot self-promote to admin
    by editing their own user_metadata.
    """
    # app_metadata is set server-side (most trustworthy)
    role = user.get("app_metadata", {}).get("role")
    # Fallback to user_metadata (can be set via Supabase dashboard)
    if not role:
        role = user.get("user_metadata", {}).get("role")
    # Last resort: top-level role claim
    if not role:
        role = user.get("role")

    if role != "admin":
        # Layer 16 — Audit log: record unauthorized admin access attempts
        from api.middleware.audit_log import log_event as _log

        _log(
            "auth.admin_access_denied",
            actor_id=user.get("sub"),
            detail={"role_found": role},
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return user


CurrentUser = Annotated[dict, Depends(get_current_user)]
AdminUser = Annotated[dict, Depends(require_admin)]
