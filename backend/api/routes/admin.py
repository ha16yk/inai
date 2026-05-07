"""Admin routes — dashboard analytics + kanban task management."""

from __future__ import annotations

from typing import TYPE_CHECKING, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from api.middleware.audit_log import log_event
from lib.supabase import get_supabase

if TYPE_CHECKING:
    from uuid import UUID

    from api.middleware.auth import AdminUser

router = APIRouter(prefix="/admin", tags=["admin"])

# Layer 18 — Allowed kanban columns (Literal rejects anything else at parse time)
_KanbanColumn = Literal["todo", "in_progress", "review", "done"]


class _ChecklistItem(BaseModel):
    """Layer 18 — Validated checklist item shape."""

    label: str = Field(..., min_length=1, max_length=200)
    done: bool = False


class TaskCreate(BaseModel):
    """Create a new kanban task.

    Layer 18: title is length-bounded; column is a strict enum; checklist
    items are individually validated so oversized or malformed payloads are
    rejected by Pydantic before any DB write.
    """

    title: str = Field(..., min_length=1, max_length=500)
    project_id: str | None = None
    column: _KanbanColumn = "todo"
    checklist: list[_ChecklistItem] = Field(default_factory=list, max_length=50)


@router.get("/dashboard")
async def dashboard_stats(_admin: AdminUser) -> dict:
    """Return key platform metrics for the admin dashboard."""
    db = get_supabase()

    clients_result = db.table("profiles").select("id", count="exact").execute()
    solutions_result = (
        db.table("solutions")
        .select("id", count="exact")
        .eq("is_published", True)
        .execute()
    )
    leads_result = db.table("leads").select("id", count="exact").execute()
    projects_result = db.table("projects").select("id", count="exact").execute()

    return {
        "total_clients": clients_result.count or 0,
        "total_solutions": solutions_result.count or 0,
        "total_leads": leads_result.count or 0,
        "total_projects": projects_result.count or 0,
    }


@router.get("/tasks")
async def list_tasks(_admin: AdminUser) -> list[dict]:
    """Return all kanban tasks."""
    db = get_supabase()
    result = (
        db.table("tasks")
        .select("*, projects(name, client_id)")
        .order("created_at", desc=True)
        .execute()
    )
    return result.data


@router.post("/tasks")
async def create_task(body: TaskCreate, request: Request, admin: AdminUser) -> dict:
    """Create a new kanban task."""
    db = get_supabase()
    payload = body.model_dump()
    result = db.table("tasks").insert(payload).execute()
    record = result.data[0]

    # Layer 16 — audit log
    log_event(
        "admin.task_create",
        actor_id=admin["sub"],
        actor_ip=(
            request.headers.get("x-forwarded-for", "").split(",")[0].strip() or None
        ),
        target_type="task",
        target_id=record.get("id"),
    )
    return record


class TaskUpdate(BaseModel):
    """Update a kanban task.

    Layer 18: same field-level constraints as TaskCreate.
    """

    title: str | None = Field(None, min_length=1, max_length=500)
    column: _KanbanColumn | None = None
    checklist: list[_ChecklistItem] | None = Field(None, max_length=50)


@router.patch("/tasks/{task_id}")
async def update_task(
    task_id: UUID, body: TaskUpdate, request: Request, admin: AdminUser
) -> dict:
    """Update a kanban task (move column, edit title, update checklist)."""
    db = get_supabase()
    updates = body.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")
    result = db.table("tasks").update(updates).eq("id", str(task_id)).execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Task not found")

    log_event(
        "admin.task_update",
        actor_id=admin["sub"],
        actor_ip=(
            request.headers.get("x-forwarded-for", "").split(",")[0].strip() or None
        ),
        target_type="task",
        target_id=str(task_id),
        detail={"fields": list(updates.keys())},
    )
    return result.data[0]


@router.delete("/tasks/{task_id}")
async def delete_task(task_id: UUID, request: Request, admin: AdminUser) -> dict:
    """Delete a kanban task."""
    db = get_supabase()
    db.table("tasks").delete().eq("id", str(task_id)).execute()

    log_event(
        "admin.task_delete",
        actor_id=admin["sub"],
        actor_ip=(
            request.headers.get("x-forwarded-for", "").split(",")[0].strip() or None
        ),
        target_type="task",
        target_id=str(task_id),
    )
    return {"deleted": str(task_id)}
