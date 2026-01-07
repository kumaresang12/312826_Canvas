"""Canvas Document Models."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class CanvasCreate(BaseModel):
    """Request model for creating a canvas."""

    name: str = Field(..., min_length=1, max_length=255)
    description: str | None = None


class CanvasUpdate(BaseModel):
    """Request model for updating a canvas."""

    name: str | None = Field(None, min_length=1, max_length=255)
    description: str | None = None
    nodes: list[dict[str, Any]] | None = None
    connections: list[dict[str, Any]] | None = None


class CanvasDocument(BaseModel):
    """Canvas document model."""

    id: str
    name: str
    description: str | None = None
    nodes: list[dict[str, Any]] = []
    connections: list[dict[str, Any]] = []
    created_at: datetime
    updated_at: datetime
    created_by: str
    version: int = 1


class CanvasListResponse(BaseModel):
    """Response model for listing canvas documents."""

    items: list[CanvasDocument]
    total: int
    page: int
    page_size: int

