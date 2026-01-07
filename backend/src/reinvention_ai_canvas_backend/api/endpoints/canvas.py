"""
Canvas API Endpoints
"""

from datetime import datetime
from typing import Any
from uuid import uuid4

import structlog
from fastapi import APIRouter, HTTPException, status

from reinvention_ai_canvas_backend.models.canvas import (
    CanvasDocument,
    CanvasCreate,
    CanvasUpdate,
    CanvasListResponse,
)

logger = structlog.get_logger(__name__)
router = APIRouter()

# In-memory storage (replace with database in production)
_canvas_store: dict[str, CanvasDocument] = {}


@router.get("", response_model=CanvasListResponse)
async def list_canvas(
    page: int = 1,
    page_size: int = 20,
) -> CanvasListResponse:
    """List all canvas documents."""
    items = list(_canvas_store.values())
    items.sort(key=lambda x: x.updated_at, reverse=True)

    start = (page - 1) * page_size
    end = start + page_size

    return CanvasListResponse(
        items=items[start:end],
        total=len(items),
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=CanvasDocument, status_code=status.HTTP_201_CREATED)
async def create_canvas(data: CanvasCreate) -> CanvasDocument:
    """Create a new canvas document."""
    now = datetime.utcnow()
    canvas = CanvasDocument(
        id=str(uuid4()),
        name=data.name,
        description=data.description,
        nodes=[],
        connections=[],
        created_at=now,
        updated_at=now,
        created_by="system",  # Replace with actual user
        version=1,
    )

    _canvas_store[canvas.id] = canvas
    logger.info("Canvas created", canvas_id=canvas.id, name=canvas.name)

    return canvas


@router.get("/{canvas_id}", response_model=CanvasDocument)
async def get_canvas(canvas_id: str) -> CanvasDocument:
    """Get a canvas document by ID."""
    canvas = _canvas_store.get(canvas_id)
    if not canvas:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Canvas {canvas_id} not found",
        )
    return canvas


@router.put("/{canvas_id}", response_model=CanvasDocument)
async def update_canvas(canvas_id: str, data: CanvasUpdate) -> CanvasDocument:
    """Update a canvas document."""
    canvas = _canvas_store.get(canvas_id)
    if not canvas:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Canvas {canvas_id} not found",
        )

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(canvas, key, value)

    canvas.updated_at = datetime.utcnow()
    canvas.version += 1

    logger.info("Canvas updated", canvas_id=canvas_id, version=canvas.version)
    return canvas


@router.delete("/{canvas_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_canvas(canvas_id: str) -> None:
    """Delete a canvas document."""
    if canvas_id not in _canvas_store:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Canvas {canvas_id} not found",
        )

    del _canvas_store[canvas_id]
    logger.info("Canvas deleted", canvas_id=canvas_id)


@router.post("/{canvas_id}/duplicate", response_model=CanvasDocument)
async def duplicate_canvas(canvas_id: str) -> CanvasDocument:
    """Duplicate a canvas document."""
    original = _canvas_store.get(canvas_id)
    if not original:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Canvas {canvas_id} not found",
        )

    now = datetime.utcnow()
    duplicate = CanvasDocument(
        id=str(uuid4()),
        name=f"{original.name} (Copy)",
        description=original.description,
        nodes=original.nodes.copy(),
        connections=original.connections.copy(),
        created_at=now,
        updated_at=now,
        created_by="system",
        version=1,
    )

    _canvas_store[duplicate.id] = duplicate
    logger.info("Canvas duplicated", original_id=canvas_id, new_id=duplicate.id)

    return duplicate

