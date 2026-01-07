"""Node Models."""

from typing import Any

from pydantic import BaseModel, Field


class Position(BaseModel):
    """Node position."""

    x: float
    y: float


class Size(BaseModel):
    """Node size."""

    width: float
    height: float


class NodeCreate(BaseModel):
    """Request model for creating a node."""

    type: str
    position: Position
    size: Size | None = None
    data: dict[str, Any] | None = None


class NodeUpdate(BaseModel):
    """Request model for updating a node."""

    type: str | None = None
    position: Position | None = None
    size: Size | None = None
    data: dict[str, Any] | None = None


class CanvasNode(BaseModel):
    """Canvas node model."""

    id: str
    type: str
    position: Position | dict[str, float]
    size: Size | dict[str, float]
    data: dict[str, Any] = {}
    metadata: dict[str, Any] = {}

