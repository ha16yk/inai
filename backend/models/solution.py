"""Solution Pydantic models."""

from __future__ import annotations

from typing import TYPE_CHECKING, Literal

from pydantic import BaseModel, ConfigDict, Field

if TYPE_CHECKING:
    from uuid import UUID

PricingTier = Literal["starter", "growth", "enterprise"]
DemoType = Literal["voice", "crm", "cv", "automation", "erp", "analytics", "none"]
Category = Literal[
    "crm",
    "ai_agents",
    "automations",
    "computer_vision",
    "erp",
    "analytics",
]


class SolutionBase(BaseModel):
    """Fields common to create / read."""

    model_config = ConfigDict(populate_by_name=True)

    slug: str = Field(..., description="URL-safe identifier")
    category: Category
    title_en: str
    title_am: str
    title_ru: str
    short_desc_en: str
    short_desc_am: str
    short_desc_ru: str
    industries: list[str] = Field(default_factory=list)
    complexity_rating: int = Field(ge=1, le=5)
    pricing_tier: PricingTier
    pricing_from: int | None = Field(None, description="Starting price in AMD")
    demo_type: DemoType = "none"
    is_featured: bool = False
    is_published: bool = True


class SolutionDetail(SolutionBase):
    """Full solution record returned from DB."""

    id: UUID
    long_desc_en: str | None = None
    long_desc_am: str | None = None
    long_desc_ru: str | None = None
    pain_points: list[str] = Field(default_factory=list)
    features: list[str] = Field(default_factory=list)
    roi_estimate: str | None = None


class SolutionListItem(SolutionBase):
    """Lightweight item for catalog grid."""

    id: UUID
    roi_estimate: str | None = None


class SolutionListResponse(BaseModel):
    """Paginated solution list."""

    items: list[SolutionListItem]
    total: int
    page: int
    per_page: int
