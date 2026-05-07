"""Tests for billing route validation logic."""

from __future__ import annotations

import pytest
from backend.api.routes.billing import PaymentProofBody
from pydantic import ValidationError


class TestPaymentProofUrl:
    def _make(self, url: str) -> PaymentProofBody:
        return PaymentProofBody(proof_url=url)

    def test_valid_supabase_url_accepted(self) -> None:
        body = self._make(
            "https://abcdef.supabase.co/storage/v1/object/public/invoices/proof.pdf"
        )
        assert body.proof_url.startswith("https://")

    def test_http_rejected(self) -> None:
        with pytest.raises(ValidationError):
            self._make("http://abcdef.supabase.co/storage/v1/object/public/x.pdf")

    def test_non_supabase_domain_rejected(self) -> None:
        with pytest.raises(ValidationError):
            self._make("https://evil.com/malware.pdf")

    def test_path_traversal_rejected(self) -> None:
        with pytest.raises(ValidationError):
            self._make("https://abcdef.supabase.co/storage/../etc/passwd")

    def test_ftp_scheme_rejected(self) -> None:
        with pytest.raises(ValidationError):
            self._make("ftp://abcdef.supabase.co/file.pdf")

    def test_empty_url_rejected(self) -> None:
        with pytest.raises(ValidationError):
            self._make("")


class TestRateLimit:
    """Test in-process rate limiter logic."""

    def setup_method(self) -> None:
        # Clear store between tests
        from backend.api.middleware.rate_limit import _store

        _store.clear()

    def test_allows_requests_within_limit(self) -> None:
        from backend.api.middleware.rate_limit import _check

        for _ in range(5):
            assert _check("test-key", limit=5, window_s=60) is True

    def test_blocks_after_limit_exceeded(self) -> None:
        from backend.api.middleware.rate_limit import _check

        for _ in range(10):
            _check("key2", limit=10, window_s=60)

        assert _check("key2", limit=10, window_s=60) is False

    def test_different_keys_are_independent(self) -> None:
        from backend.api.middleware.rate_limit import _check

        for _ in range(10):
            _check("key-a", limit=10, window_s=60)

        # key-b should still be allowed
        assert _check("key-b", limit=10, window_s=60) is True

    def test_window_reset_allows_new_requests(self) -> None:
        import time

        from backend.api.middleware.rate_limit import _check, _store

        # Manually insert an expired record
        _store["key-c"] = (10, time.monotonic() - 120)  # expired 2 min ago

        # Should be allowed (new window)
        assert _check("key-c", limit=10, window_s=60) is True
