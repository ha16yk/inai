"""Solutions API routes — GET /solutions, GET /solutions/{slug}."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.supabase import get_supabase
from models.solution import (
    Category,
    SolutionDetail,
    SolutionListItem,
    SolutionListResponse,
)

if TYPE_CHECKING:
    from supabase import Client

router = APIRouter(prefix="/solutions", tags=["solutions"])

# Layer 9 — Characters that have special meaning in PostgREST filter syntax
_POSTGREST_ESCAPE_RE = re.compile(r"[%,.()*\\]")

# Layer 22 — Pagination: max page to prevent deep-scan DoS
_MAX_PAGE = 500


def _sanitize_search(q: str) -> str:
    """Escape PostgREST filter metacharacters and limit length.

    Layer 9: Prevents filter injection via the search parameter.
    """
    q = q[:100]
    return _POSTGREST_ESCAPE_RE.sub(r"\\\g<0>", q)


def _supabase() -> Client:
    return get_supabase()


class _ListParams:
    """Bundle list query params to stay under the 5-arg limit."""

    def __init__(
        self,
        category: Category | None = Query(None),  # noqa: B008
        industry: str | None = Query(None),
        q: str | None = Query(None, description="Full-text search", max_length=100),
        page: int = Query(1, ge=1, le=_MAX_PAGE),
        per_page: int = Query(24, ge=1, le=100),
    ) -> None:
        """Initialise list params."""
        self.category = category
        self.industry = industry
        self.q = q
        self.page = page
        self.per_page = per_page


@router.get("", response_model=SolutionListResponse)
async def list_solutions(
    db: Annotated[Client, Depends(_supabase)],
    params: Annotated[_ListParams, Depends()],
) -> SolutionListResponse:
    """Return a paginated, filtered list of published solutions."""
    offset = (params.page - 1) * params.per_page

    query = (
        db.table("solutions")
        .select("*", count="exact")
        .eq("is_published", value=True)
        .order("is_featured", desc=True)
        .order("created_at", desc=False)
        .range(offset, offset + params.per_page - 1)
    )

    if params.category:
        query = query.eq("category", params.category)

    if params.industry:
        query = query.contains("industries", [params.industry])

    if params.q:
        safe_q = _sanitize_search(params.q)
        query = query.or_(
            f"title_en.ilike.%{safe_q}%,short_desc_en.ilike.%{safe_q}%"
        )

    result = query.execute()

    items = [SolutionListItem.model_validate(row) for row in result.data]
    total = result.count or len(items)

    return SolutionListResponse(
        items=items, total=total, page=params.page, per_page=params.per_page
    )


@router.get("/{slug}", response_model=SolutionDetail)
async def get_solution(
    slug: str,
    db: Annotated[Client, Depends(_supabase)],
) -> SolutionDetail:
    """Return a single solution by slug."""
    # Layer 22 — Slug sanity: only allow alphanumeric + hyphens
    if not re.match(r"^[a-z0-9-]{1,120}$", slug):
        raise HTTPException(status_code=404, detail="Solution not found")

    result = (
        db.table("solutions")
        .select("*")
        .eq("slug", slug)
        .eq("is_published", value=True)
        .maybe_single()
        .execute()
    )

    if not result.data:
        raise HTTPException(status_code=404, detail="Solution not found")

    return SolutionDetail.model_validate(result.data)
