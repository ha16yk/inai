"""Agent-level tests with mocked Anthropic responses.

All Anthropic API calls are intercepted with unittest.mock so no real API
key or network access is required. Supabase calls are also mocked where
agents fetch context data.
"""

from __future__ import annotations

from types import SimpleNamespace
from typing import ClassVar
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_anthropic_response(text: str) -> SimpleNamespace:
    """Build a minimal object that looks like anthropic.types.Message."""
    content_block = SimpleNamespace(text=text)
    return SimpleNamespace(content=[content_block])


# ---------------------------------------------------------------------------
# qualification_agent
# ---------------------------------------------------------------------------


class TestQualificationAgent:
    """Tests for backend.agents.qualification_agent.next_message."""

    @pytest.mark.asyncio
    async def test_mid_conversation_no_score(self) -> None:
        """A mid-conversation reply without a <score> block leaves state incomplete."""
        from backend.agents.qualification_agent import QualificationState, next_message

        reply = "Great! What industry is your business in?"
        mock_response = _make_anthropic_response(reply)

        with patch("anthropic.AsyncAnthropic") as MockClient:
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            state = QualificationState(messages=[])
            state = await next_message(state, "Hi, I need help automating invoices.")

        assert state.is_complete is False
        assert state.score is None
        assert state.messages[-1]["content"] == reply

    @pytest.mark.asyncio
    async def test_final_turn_extracts_score(self) -> None:
        """After 6 answers the agent embeds a <score> block; state becomes complete."""
        from backend.agents.qualification_agent import QualificationState, next_message

        score_payload = '{"score": 8.0, "summary": "High-value lead ready to proceed."}'
        reply = f"Thank you for sharing! <score>{score_payload}</score>"
        mock_response = _make_anthropic_response(reply)

        with patch("anthropic.AsyncAnthropic") as MockClient:
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            state = QualificationState(messages=[])
            state = await next_message(state, "Our timeline is 3 months.")

        assert state.is_complete is True
        assert state.score == 8.0

    @pytest.mark.asyncio
    async def test_messages_accumulate(self) -> None:
        """Each call appends both user and assistant turns to state.messages."""
        from backend.agents.qualification_agent import QualificationState, next_message

        mock_response = _make_anthropic_response("What industry are you in?")

        with patch("anthropic.AsyncAnthropic") as MockClient:
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            state = QualificationState(messages=[])
            state = await next_message(state, "Hello!")

        assert len(state.messages) == 2
        assert state.messages[0]["role"] == "user"
        assert state.messages[1]["role"] == "assistant"

    @pytest.mark.asyncio
    async def test_low_score_persists(self) -> None:
        """Score below threshold is still stored correctly."""
        from backend.agents.qualification_agent import QualificationState, next_message

        score_payload = '{"score": 2.5, "summary": "Not ready."}'
        reply = f"I see. <score>{score_payload}</score>"
        mock_response = _make_anthropic_response(reply)

        with patch("anthropic.AsyncAnthropic") as MockClient:
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            state = QualificationState(messages=[])
            state = await next_message(state, "We have no budget.")

        assert state.score == 2.5
        assert state.is_complete is True


# ---------------------------------------------------------------------------
# support_agent
# ---------------------------------------------------------------------------


class TestSupportAgent:
    """Tests for backend.agents.support_agent.handle_message."""

    def _patch_supabase_no_projects(self):
        """Return a mock Supabase client with no active projects."""
        mock_db = MagicMock()
        mock_db.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value = MagicMock(
            data=[]
        )
        return mock_db

    @pytest.mark.asyncio
    async def test_normal_reply(self) -> None:
        """Non-escalation message returns response without escalation flag."""
        from backend.agents.support_agent import handle_message

        mock_db = self._patch_supabase_no_projects()
        mock_response = _make_anthropic_response(
            "Your invoice #42 is currently in 'sent' status. "
            "Payment is due within 30 days of the issue date."
        )

        with (
            patch("backend.agents.support_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            result = await handle_message("client-1", "When is my invoice due?", [])

        assert result.should_escalate is False
        assert result.escalation_reason is None
        assert "invoice" in result.message.lower()

    @pytest.mark.asyncio
    async def test_escalation_extracted(self) -> None:
        """<escalate> tag is stripped from message text and sets escalation fields."""
        from backend.agents.support_agent import handle_message

        mock_db = self._patch_supabase_no_projects()
        raw = (
            "I'm sorry to hear you're frustrated. "
            "<escalate>Client threatening legal action over billing dispute.</escalate>"
        )
        mock_response = _make_anthropic_response(raw)

        with (
            patch("backend.agents.support_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            result = await handle_message("client-2", "I'm suing you!", [])

        assert result.should_escalate is True
        assert "legal action" in result.escalation_reason
        assert "<escalate>" not in result.message

    @pytest.mark.asyncio
    async def test_project_context_injected(self) -> None:
        """If client has active projects, the system prompt is extended with them."""
        from backend.agents.support_agent import handle_message

        mock_db = MagicMock()
        mock_db.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value = MagicMock(
            data=[{"solution_name": "Invoice Bot", "stage": "in_progress"}]
        )
        mock_response = _make_anthropic_response(
            "Your Invoice Bot project is in progress."
        )

        with (
            patch("backend.agents.support_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            result = await handle_message("client-3", "What's the status?", [])

        # Verify the messages.create call included project context in system
        call_kwargs = instance.messages.create.call_args.kwargs
        assert "Invoice Bot" in call_kwargs["system"]
        assert result.message


# ---------------------------------------------------------------------------
# matcher_agent
# ---------------------------------------------------------------------------


class TestMatcherAgent:
    """Tests for backend.agents.matcher_agent.match_solutions."""

    _CATALOG: ClassVar[list[dict]] = [
        {
            "slug": "invoice-bot",
            "title_en": "Invoice Bot",
            "category": "Finance",
            "short_desc_en": "Automates invoice generation.",
        },
        {
            "slug": "lead-qualify",
            "title_en": "Lead Qualifier",
            "category": "Sales",
            "short_desc_en": "Scores inbound leads automatically.",
        },
    ]

    _VALID_JSON: ClassVar[str] = """{
        "matches": [
            {"slug": "invoice-bot", "title": "Invoice Bot", "category": "Finance",
             "score": 0.95, "explanation": "Directly automates your billing workflow."},
            {"slug": "lead-qualify", "title": "Lead Qualifier", "category": "Sales",
             "score": 0.72, "explanation": "Helps prioritise follow-ups."},
            {"slug": "support-bot", "title": "Support Bot", "category": "Support",
             "score": 0.60, "explanation": "Reduces support ticket volume."}
        ],
        "summary": "Invoice Bot is the best fit for your billing problem."
    }"""

    @pytest.mark.asyncio
    async def test_returns_match_response(self) -> None:
        """Valid JSON from Claude is parsed into a MatchResponse object."""
        from backend.agents.matcher_agent import MatchResponse, match_solutions

        mock_db = MagicMock()
        mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
            data=self._CATALOG
        )
        mock_response = _make_anthropic_response(self._VALID_JSON)

        with (
            patch("backend.agents.matcher_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            result = await match_solutions(
                "We spend 20 hours a month on manual invoicing."
            )

        assert isinstance(result, MatchResponse)
        assert len(result.matches) == 3
        assert result.matches[0].slug == "invoice-bot"
        assert result.matches[0].score == 0.95

    @pytest.mark.asyncio
    async def test_summary_present(self) -> None:
        """MatchResponse.summary is populated from Claude's JSON."""
        from backend.agents.matcher_agent import match_solutions

        mock_db = MagicMock()
        mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
            data=self._CATALOG
        )
        mock_response = _make_anthropic_response(self._VALID_JSON)

        with (
            patch("backend.agents.matcher_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            result = await match_solutions("billing problem")

        assert "Invoice Bot" in result.summary

    @pytest.mark.asyncio
    async def test_catalog_passed_to_claude(self) -> None:
        """Solution catalog fetched from DB is included in the Claude prompt."""
        from backend.agents.matcher_agent import match_solutions

        mock_db = MagicMock()
        mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
            data=self._CATALOG
        )
        mock_response = _make_anthropic_response(self._VALID_JSON)

        with (
            patch("backend.agents.matcher_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            await match_solutions("automate my finances")

        call_kwargs = instance.messages.create.call_args.kwargs
        user_content = call_kwargs["messages"][0]["content"]
        assert "invoice-bot" in user_content
        assert "lead-qualify" in user_content

    @pytest.mark.asyncio
    async def test_invalid_json_raises(self) -> None:
        """If Claude returns non-JSON, a ValidationError or JSONDecodeError is raised."""
        import json

        from backend.agents.matcher_agent import match_solutions

        mock_db = MagicMock()
        mock_db.table.return_value.select.return_value.eq.return_value.execute.return_value = MagicMock(
            data=self._CATALOG
        )
        mock_response = _make_anthropic_response("Sorry, I can't help with that.")

        with (
            patch("backend.agents.matcher_agent.get_supabase", return_value=mock_db),
            patch("anthropic.AsyncAnthropic") as MockClient,
        ):
            instance = MockClient.return_value
            instance.messages = MagicMock()
            instance.messages.create = AsyncMock(return_value=mock_response)

            with pytest.raises((json.JSONDecodeError, Exception)):
                await match_solutions("random query")
