"""Rate limiter — Upstash Redis when configured, in-process fallback.

Layer 14: Per-user and per-IP rate limiting on expensive API endpoints.

Limits:
  - Chat message:     10 req / 60 s  per user
  - AI matcher:        5 req / 60 s  per user
  - Billing mutation: 20 req / 3600 s per user
  - Global per-IP:   120 req / 60 s  (DDoS guard)

Backend selection (automatic):
  UPSTASH_REDIS_URL + UPSTASH_REDIS_TOKEN set → Upstash Redis
    - Survives restarts, works across multiple replicas
  Not set → in-process dict (dev / single-replica only)
"""

from __future__ import annotations

import logging
import time
from collections import defaultdict
from threading import Lock
from typing import TYPE_CHECKING

from fastapi import HTTPException, Request, status

if TYPE_CHECKING:
    from collections.abc import Awaitable, Callable

    from upstash_redis import Redis

logger = logging.getLogger(__name__)

# ─── Backend selection ───────────────────────────────────────────────────────

def _make_redis_backend() -> Redis | None:
    """Return an Upstash Redis client, or None if not configured."""
    try:
        from lib.config import settings
        if not settings.upstash_redis_url or not settings.upstash_redis_token:
            return None
        from upstash_redis import Redis
        return Redis(
            url=settings.upstash_redis_url,
            token=settings.upstash_redis_token,
        )
    except Exception:  # noqa: BLE001
        logger.warning(
            "Upstash Redis not available — falling back to in-process rate limiter"
        )
        return None


_redis = _make_redis_backend()

if _redis:
    logger.info("Rate limiter: Upstash Redis backend")
else:
    logger.info("Rate limiter: in-process backend (single-replica only)")


# ─── In-process backend ──────────────────────────────────────────────────────

_lock = Lock()
_store: dict[str, tuple[int, float]] = defaultdict(lambda: (0, 0.0))


def _inprocess_check(key: str, limit: int, window_s: int) -> bool:
    now = time.monotonic()
    with _lock:
        count, window_start = _store[key]
        if now - window_start >= window_s:
            _store[key] = (1, now)
            return True
        if count >= limit:
            return False
        _store[key] = (count + 1, window_start)
        return True


def _prune_store() -> None:
    """Remove stale entries (called hourly from main.py startup task)."""
    now = time.monotonic()
    with _lock:
        stale = [k for k, (_, ts) in _store.items() if now - ts > 7200]
        for k in stale:
            del _store[k]


# ─── Upstash backend ─────────────────────────────────────────────────────────

def _redis_check(key: str, limit: int, window_s: int) -> bool:
    """Sliding-window counter via Upstash Redis INCR + EXPIRE."""
    try:
        r = _redis
        pipe = r.pipeline()
        pipe.incr(key)
        pipe.expire(key, window_s)
        results = pipe.execute()
        count = results[0]
    except Exception:  # noqa: BLE001
        # Layer 14 — Fail-CLOSED: when Redis is unavailable we deny the request
        # to prevent rate-limit bypass via deliberate Redis disruption.
        logger.critical(
            "Upstash Redis error — denying request (fail-closed). "
            "Check UPSTASH_REDIS_URL / UPSTASH_REDIS_TOKEN config."
        )
        return False
    else:
        return count <= limit


# ─── Unified check ───────────────────────────────────────────────────────────

def _check(key: str, limit: int, window_s: int) -> bool:
    if _redis:
        return _redis_check(key, limit, window_s)
    return _inprocess_check(key, limit, window_s)


# ─── Key helpers ─────────────────────────────────────────────────────────────

def _get_client_key(request: Request) -> str:
    user: dict = getattr(request.state, "user", {})
    return user.get("sub", "") or _get_ip(request)


def _get_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for", "")
    if xff:
        return xff.split(",")[0].strip()
    return request.headers.get(
        "x-real-ip", request.client.host if request.client else "unknown"
    )


# ─── Dependency factories ────────────────────────────────────────────────────

def rate_limit(
    limit: int,
    window_s: int,
    key_fn: Callable[[Request], str] | None = None,
) -> Callable[[Request], Awaitable[None]]:
    """Return a FastAPI dependency that enforces rate limits.

    Usage::

        @router.post("/message")
        async def send(
            body: ChatRequest,
            user: CurrentUser,
            _rl: None = Depends(rate_limit(10, 60)),
        ): ...
    """
    async def _dependency(request: Request) -> None:
        key_func = key_fn or _get_client_key
        key = f"rl:{request.url.path}:{key_func(request)}"
        if not _check(key, limit, window_s):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Max {limit} requests per {window_s}s.",
                headers={"Retry-After": str(window_s)},
            )
    return _dependency


def ip_rate_limit(limit: int, window_s: int) -> Callable[[Request], Awaitable[None]]:
    """IP-based rate limit dependency."""
    return rate_limit(limit, window_s, key_fn=_get_ip)


# ─── Pre-built limits ────────────────────────────────────────────────────────

chat_limit    = rate_limit(10,   60)      # 10 msg/min per user
match_limit   = rate_limit(5,    60)      # 5 matches/min per user
billing_limit = rate_limit(20, 3600)      # 20 billing ops/hr per user
public_ip_limit = ip_rate_limit(120, 60)  # 120 req/min per IP
