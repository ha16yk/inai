"""InAi FastAPI application entry point."""

import asyncio
import logging
import re as _re
import traceback
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

logger = logging.getLogger(__name__)

# ─── Sentry error monitoring ─────────────────────────────────────────────────
from lib.config import settings as _settings_early

if _settings_early.sentry_dsn:
    import sentry_sdk
    from sentry_sdk.integrations.fastapi import FastApiIntegration
    from sentry_sdk.integrations.starlette import StarletteIntegration

    sentry_sdk.init(
        dsn=_settings_early.sentry_dsn,
        environment=_settings_early.app_env,
        traces_sample_rate=_settings_early.sentry_traces_sample_rate,
        integrations=[StarletteIntegration(), FastApiIntegration()],
        # Never send PII (email, IP) to Sentry
        send_default_pii=False,
    )

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

import api.middleware.rate_limit as _rl_mod
from api.routes import (
    admin,
    billing,
    chat,
    clients,
    leads,
    match,
    notifications,
    projects,
    solutions,
)
from lib.config import settings

# ─── Layer 27: Rate limit store cleanup ──────────────────────────────────────

async def _prune_rate_limits() -> None:
    """Periodically remove stale entries from the rate-limit store."""
    while True:
        await asyncio.sleep(3600)
        _rl_mod._prune_store()  # noqa: SLF001


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Application startup/shutdown lifecycle."""
    _bg_task = asyncio.create_task(_prune_rate_limits())
    from scheduler import start_scheduler
    start_scheduler()
    yield
    _bg_task.cancel()


app = FastAPI(
    title="InAi API",
    description="AI business solutions platform backend",
    version="0.1.0",
    lifespan=lifespan,
    # Layer 7 — Disable automatic OpenAPI docs in production to reduce attack surface
    docs_url="/docs" if settings.app_env != "production" else None,
    redoc_url="/redoc" if settings.app_env != "production" else None,
    # Layer 25 — Hide OpenAPI schema in production
    openapi_url="/openapi.json" if settings.app_env != "production" else None,
)

# ─── Layer 7a: CORS — restrict to specific origins, methods, and headers ─────
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
if not origins:
    # Fail-closed: if CORS_ORIGINS is empty, reject all cross-origin requests
    origins = []

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    # Layer 7b — Explicit method whitelist
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    # Layer 7c — Explicit header whitelist
    allow_headers=["Authorization", "Content-Type", "X-Requested-With", "X-Request-ID"],
    max_age=600,
)


# ─── Layer 18: Request body size limit ──────────────────────────────────────
_MAX_BODY_SIZE = 1 * 1024 * 1024  # 1 MB default limit

@app.middleware("http")
async def limit_request_body(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Reject requests whose Content-Length exceeds 1 MB.

    Layer 18: Prevents large-body DoS attacks and oversized payload injection.
    File uploads go through Next.js directly, not through this API.
    """
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > _MAX_BODY_SIZE:
                from fastapi.responses import JSONResponse
                return JSONResponse(
                    status_code=413,
                    content={"detail": "Request body too large (max 1 MB)"},
                )
        except ValueError:
            pass  # Malformed Content-Length → let FastAPI handle it
    return await call_next(request)


# ─── Layer 5: Admin IP whitelist ─────────────────────────────────────────────
_ADMIN_IPS: frozenset[str] = frozenset(
    ip.strip()
    for ip in settings.admin_ip_whitelist.split(",")
    if ip.strip()
)


def _client_ip(request: Request) -> str:
    """Extract the client IP.

    When behind a trusted reverse proxy (Nginx, Cloudflare), use
    X-Real-IP which the proxy sets to the true client IP.
    Falls back to X-Forwarded-For first hop, then direct connection.
    """
    real_ip = request.headers.get("x-real-ip", "")
    if real_ip:
        return real_ip.strip()
    xff = request.headers.get("x-forwarded-for", "")
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else ""


@app.middleware("http")
async def enforce_admin_ip_whitelist(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Layer 5 — Reject /api/admin/* requests from non-whitelisted IPs.

    If ADMIN_IP_WHITELIST is empty the check is skipped (dev default).
    """
    if _ADMIN_IPS and request.url.path.startswith("/api/admin"):
        client_ip = _client_ip(request)
        if client_ip not in _ADMIN_IPS:
            from fastapi.responses import JSONResponse
            return JSONResponse(
                status_code=403,
                content={"detail": "Forbidden"},
            )
    return await call_next(request)


# ─── Error reporting: forward 500s to admin error log ────────────────────────

@app.middleware("http")
async def report_errors_to_admin(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Forward unhandled backend 500s to the admin error panel."""
    try:
        response: Response = await call_next(request)
    except Exception as exc:
        # Report to admin panel (fire-and-forget)
        try:
            import httpx as _httpx
            _app_url = settings.app_url.rstrip("/")
            async with _httpx.AsyncClient() as _client:
                await _client.post(
                    f"{_app_url}/api/errors",
                    json={
                        "type": "backend",
                        "message": str(exc),
                        "stack": traceback.format_exc(),
                        "url": str(request.url),
                    },
                    timeout=3,
                )
        except Exception:  # noqa: BLE001
            logger.warning("Failed to report error to admin panel")
        raise
    else:
        return response


# ─── Layer 15: Request ID tracking ───────────────────────────────────────────
_UUID_RE = _re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    _re.IGNORECASE,
)


@app.middleware("http")
async def add_request_id(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Attach a unique X-Request-ID to every response for log correlation.

    Layer 15: Caller-supplied IDs are accepted only if they match UUID format
    (prevents log injection via oversized or malicious IDs).
    """
    caller_id = request.headers.get("X-Request-ID", "")
    # Validate: only accept well-formed UUIDs from callers
    has_valid_id = caller_id and _UUID_RE.match(caller_id)
    request_id = caller_id if has_valid_id else str(uuid.uuid4())
    request.state.request_id = request_id
    response: Response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    return response


# ─── Layer 7d: Security response headers ─────────────────────────────────────
@app.middleware("http")
async def add_security_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Attach security-related HTTP response headers to every reply."""
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Strict-Transport-Security"] = (
        "max-age=31536000; includeSubDomains; preload"
    )
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    response.headers["Cross-Origin-Embedder-Policy"] = "require-corp"
    # Remove server fingerprint header
    response.headers.pop("Server", None)
    response.headers.pop("X-Powered-By", None)
    return response


_PREFIX = "/api"
app.include_router(solutions.router, prefix=_PREFIX)
app.include_router(match.router, prefix=_PREFIX)
app.include_router(chat.router, prefix=_PREFIX)
app.include_router(clients.router, prefix=_PREFIX)
app.include_router(projects.router, prefix=_PREFIX)
app.include_router(billing.router, prefix=_PREFIX)
app.include_router(notifications.router, prefix=_PREFIX)
app.include_router(admin.router, prefix=_PREFIX)
app.include_router(leads.router, prefix=_PREFIX)


@app.get("/health")
async def health_check() -> dict[str, str]:
    """Health check endpoint — no sensitive info exposed."""
    return {"status": "ok"}
