"""Tests for JWT authentication middleware."""

from __future__ import annotations

import time
from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.testclient import TestClient
from jose import jwt

# ─── Helpers ─────────────────────────────────────────────────────────────────

_SECRET = "test-secret-key-at-least-32-chars-long"
_ALG = "HS256"


def _make_token(payload: dict, secret: str = _SECRET) -> str:
    base = {"exp": int(time.time()) + 3600, "aud": "authenticated"}
    return jwt.encode({**base, **payload}, secret, algorithm=_ALG)


def _make_expired_token(payload: dict) -> str:
    base = {"exp": int(time.time()) - 10, "aud": "authenticated"}
    return jwt.encode({**base, **payload}, _SECRET, algorithm=_ALG)


# ─── Unit tests: _decode_token ────────────────────────────────────────────────

class TestDecodeToken:
    def test_valid_token_returns_payload(self) -> None:
        with patch("backend.api.middleware.auth.settings") as mock_settings:
            mock_settings.supabase_jwt_secret = _SECRET
            from backend.api.middleware.auth import _decode_token

            token = _make_token({"sub": "user-123", "role": "client"})
            payload = _decode_token(token)

        assert payload["sub"] == "user-123"

    def test_expired_token_raises_401(self) -> None:
        with patch("backend.api.middleware.auth.settings") as mock_settings:
            mock_settings.supabase_jwt_secret = _SECRET
            from backend.api.middleware.auth import _decode_token

            token = _make_expired_token({"sub": "user-123"})
            with pytest.raises(HTTPException) as exc_info:
                _decode_token(token)
        assert exc_info.value.status_code == 401

    def test_wrong_secret_raises_401(self) -> None:
        with patch("backend.api.middleware.auth.settings") as mock_settings:
            mock_settings.supabase_jwt_secret = _SECRET
            from backend.api.middleware.auth import _decode_token

            token = _make_token({"sub": "user-123"}, secret="wrong-secret-padding-here!")
            with pytest.raises(HTTPException) as exc_info:
                _decode_token(token)
        assert exc_info.value.status_code == 401

    def test_missing_audience_raises_401(self) -> None:
        """Token without aud=authenticated must be rejected."""
        with patch("backend.api.middleware.auth.settings") as mock_settings:
            mock_settings.supabase_jwt_secret = _SECRET
            from backend.api.middleware.auth import _decode_token

            token = jwt.encode(
                {"sub": "user-123", "exp": int(time.time()) + 3600},
                _SECRET,
                algorithm=_ALG,
            )
            with pytest.raises(HTTPException) as exc_info:
                _decode_token(token)
        assert exc_info.value.status_code == 401


# ─── Unit tests: require_admin ───────────────────────────────────────────────

class TestRequireAdmin:
    def _call(self, user_payload: dict) -> dict:
        from backend.api.middleware.auth import require_admin
        return require_admin(user_payload)

    def test_admin_via_app_metadata(self) -> None:
        user = {"sub": "u1", "app_metadata": {"role": "admin"}}
        result = self._call(user)
        assert result["sub"] == "u1"

    def test_admin_via_user_metadata(self) -> None:
        user = {"sub": "u1", "user_metadata": {"role": "admin"}, "app_metadata": {}}
        result = self._call(user)
        assert result["sub"] == "u1"

    def test_client_role_raises_403(self) -> None:
        user = {"sub": "u1", "app_metadata": {"role": "client"}}
        with pytest.raises(HTTPException) as exc_info:
            self._call(user)
        assert exc_info.value.status_code == 403

    def test_no_role_raises_403(self) -> None:
        user = {"sub": "u1", "app_metadata": {}, "user_metadata": {}}
        with pytest.raises(HTTPException) as exc_info:
            self._call(user)
        assert exc_info.value.status_code == 403

    def test_app_metadata_takes_priority_over_user_metadata(self) -> None:
        """app_metadata.role=client should lose even if user_metadata.role=admin."""
        user = {
            "sub": "u1",
            "app_metadata": {"role": "client"},
            "user_metadata": {"role": "admin"},  # user-editable — should be ignored
        }
        with pytest.raises(HTTPException) as exc_info:
            self._call(user)
        assert exc_info.value.status_code == 403
