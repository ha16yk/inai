"""Tests for input validation across route models."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from backend.api.routes.admin import TaskCreate, TaskUpdate
from backend.api.routes.clients import ProfileUpdate
from backend.api.routes.projects import ApprovalBody, StageUpdate


class TestTaskCreate:
    def test_valid_task(self) -> None:
        t = TaskCreate(title="Fix bug", column="todo")
        assert t.title == "Fix bug"

    def test_title_too_long_rejected(self) -> None:
        with pytest.raises(ValidationError):
            TaskCreate(title="x" * 501, column="todo")

    def test_empty_title_rejected(self) -> None:
        with pytest.raises(ValidationError):
            TaskCreate(title="", column="todo")

    def test_invalid_column_rejected(self) -> None:
        with pytest.raises(ValidationError):
            TaskCreate(title="Task", column="invalid_column")

    def test_checklist_too_many_items_rejected(self) -> None:
        with pytest.raises(ValidationError):
            TaskCreate(
                title="Task",
                checklist=[{"label": f"item {i}", "done": False} for i in range(51)],
            )

    def test_checklist_item_label_too_long_rejected(self) -> None:
        with pytest.raises(ValidationError):
            TaskCreate(
                title="Task",
                checklist=[{"label": "x" * 201, "done": False}],
            )


class TestProfileUpdate:
    def test_valid_profile(self) -> None:
        p = ProfileUpdate(full_name="Alice", phone="+374 91 123456")
        assert p.full_name == "Alice"

    def test_name_too_long_rejected(self) -> None:
        with pytest.raises(ValidationError):
            ProfileUpdate(full_name="A" * 121)

    def test_invalid_phone_rejected(self) -> None:
        with pytest.raises(ValidationError):
            ProfileUpdate(phone="NOT_A_PHONE!!!")

    def test_strips_whitespace(self) -> None:
        p = ProfileUpdate(full_name="  Alice  ")
        assert p.full_name == "Alice"

    def test_blank_name_becomes_none(self) -> None:
        p = ProfileUpdate(full_name="   ")
        assert p.full_name is None


class TestStageUpdate:
    def test_valid_stage(self) -> None:
        s = StageUpdate(stage="testing", client_email="a@example.com")
        assert s.stage == "testing"

    def test_unknown_stage_rejected(self) -> None:
        with pytest.raises(ValidationError):
            StageUpdate(stage="hacking", client_email="a@example.com")

    def test_invalid_email_rejected(self) -> None:
        with pytest.raises(ValidationError):
            StageUpdate(stage="testing", client_email="not-an-email")


class TestApprovalBody:
    def test_valid_approval(self) -> None:
        a = ApprovalBody(approved=True, feedback="Looks great")
        assert a.approved is True

    def test_feedback_too_long_rejected(self) -> None:
        with pytest.raises(ValidationError):
            ApprovalBody(approved=False, feedback="x" * 2001)

    def test_feedback_stripped(self) -> None:
        a = ApprovalBody(approved=True, feedback="  Great work  ")
        assert a.feedback == "Great work"
