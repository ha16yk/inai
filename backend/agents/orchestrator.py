"""Agent orchestrator - routes events to the appropriate sub-agent."""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel

from agents import (
    billing_agent,
    matcher_agent,
    project_manager,
    qualification_agent,
    sales_agent,
    support_agent,
)


class EventType(StrEnum):
    """All event types the orchestrator handles."""

    CHAT_MESSAGE = "chat_message"
    LEAD_CREATED = "lead_created"
    PROJECT_STAGE_CHANGED = "project_stage_changed"
    BILLING_CYCLE_END = "billing_cycle_end"
    MATCH_REQUEST = "match_request"
    FOLLOW_UP_CHECK = "follow_up_check"
    OVERDUE_CHECK = "overdue_check"


class OrchestratorEvent(BaseModel):
    """Envelope wrapping any platform event."""

    event_type: EventType
    payload: dict[str, object]


async def dispatch(event: OrchestratorEvent) -> object:
    """Route an event to the correct agent and return its response."""
    match event.event_type:
        case EventType.CHAT_MESSAGE:
            return await support_agent.handle_message(
                client_id=str(event.payload["client_id"]),
                message=str(event.payload["message"]),
                history=list(event.payload.get("history", [])),  # type: ignore[arg-type]
            )

        case EventType.LEAD_CREATED:
            state = qualification_agent.QualificationState(messages=[])
            return await qualification_agent.next_message(
                state, str(event.payload.get("initial_message", "Hello"))
            )

        case EventType.PROJECT_STAGE_CHANGED:
            return await project_manager.notify_stage_change(
                project_id=str(event.payload["project_id"]),
                new_stage=str(event.payload["new_stage"]),
                client_email=str(event.payload["client_email"]),
                client_phone=str(event.payload["client_phone"])
                if event.payload.get("client_phone")
                else None,
            )

        case EventType.BILLING_CYCLE_END:
            return await billing_agent.generate_draft_invoices()

        case EventType.MATCH_REQUEST:
            return await matcher_agent.match_solutions(str(event.payload["problem"]))

        case EventType.FOLLOW_UP_CHECK:
            return await sales_agent.follow_up_unbooked_leads()

        case EventType.OVERDUE_CHECK:
            return await project_manager.check_overdue_projects()

        case _:
            msg = f"Unknown event type: {event.event_type}"
            raise ValueError(msg)
