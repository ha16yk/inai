"""Application settings loaded from environment variables.

Layer 32 — All secrets are loaded from env vars; no defaults for
production-critical values.  Missing keys are caught at startup,
not at the point of first use.
"""

from __future__ import annotations

import logging

from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)


class Settings(BaseSettings):
    """All environment variables used by the backend."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Supabase
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    # Anthropic
    anthropic_api_key: str = ""

    # Twilio
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    # Resend
    resend_api_key: str = ""
    resend_from_email: str = "noreply@inai.am"

    # App
    # Layer 5 — comma-separated IP allowlist for /api/admin/* endpoints
    # Empty = no restriction (development default; set in production!)
    admin_ip_whitelist: str = ""
    app_env: str = "development"
    cors_origins: str = "http://localhost:3000"
    # Internal service-to-service token (frontend → backend internal routes)
    # Generate with: python -c "import secrets; print(secrets.token_hex(32))"
    internal_token: str = ""

    # Upstash Redis (optional — falls back to in-process rate limiter if not set)
    upstash_redis_url: str = ""
    upstash_redis_token: str = ""

    # Sentry
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1

    # Error monitoring — base URL of the Next.js frontend (for forwarding backend 500s)
    app_url: str = "http://localhost:3000"

    def warn_missing(self) -> None:
        """Log warnings for unset production-critical secrets at startup."""
        critical = {
            "SUPABASE_URL": self.supabase_url,
            "SUPABASE_SERVICE_ROLE_KEY": self.supabase_service_role_key,
            "SUPABASE_JWT_SECRET": self.supabase_jwt_secret,
        }
        for name, value in critical.items():
            if not value:
                logger.warning("Missing required env var: %s", name)

        if self.app_env == "production":
            if not self.admin_ip_whitelist:
                # Layer 5 — In production, ADMIN_IP_WHITELIST must be set.
                # Log as CRITICAL so monitoring tools alert on this immediately.
                logger.critical(
                    "ADMIN_IP_WHITELIST is empty in production — "
                    "all IPs can reach /api/admin/* endpoints. "
                    "Set ADMIN_IP_WHITELIST=<comma-separated IPs> immediately."
                )
            if not self.internal_token:
                logger.critical(
                    "INTERNAL_TOKEN is not set in production — "
                    "internal service calls to /leads/qualify/* will be blocked. "
                    "Generate with: python -c"
                    ' "import secrets; print(secrets.token_hex(32))"'
                )
            # Layer 7a — Validate CORS origins are HTTPS in production
            _origins = (o.strip() for o in self.cors_origins.split(",") if o.strip())
            for origin in _origins:
                if origin.startswith("http://") and "localhost" not in origin:
                    logger.critical(
                        "Insecure HTTP CORS origin in production: %s — "
                        "use HTTPS for all production origins.",
                        origin,
                    )


settings = Settings()
settings.warn_missing()
