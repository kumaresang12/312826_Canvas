"""
Nodes API Endpoints
"""

from datetime import datetime
from uuid import uuid4

import structlog
from fastapi import APIRouter, HTTPException, status

from reinvention_ai_canvas_backend.models.nodes import (
    CanvasNode,
    NodeCreate,
    NodeUpdate,
)

logger = structlog.get_logger(__name__)
router = APIRouter()


@router.post("/{canvas_id}", response_model=CanvasNode, status_code=status.HTTP_201_CREATED)
async def create_node(canvas_id: str, data: NodeCreate) -> CanvasNode:
    """Create a new node in a canvas."""
    now = datetime.utcnow()
    node = CanvasNode(
        id=str(uuid4()),
        type=data.type,
        position=data.position,
        size=data.size,
        data=data.data or {},
        metadata={
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
            "created_by": "system",
            "version": 1,
        },
    )

    logger.info("Node created", canvas_id=canvas_id, node_id=node.id)
    return node


@router.put("/{canvas_id}/{node_id}", response_model=CanvasNode)
async def update_node(canvas_id: str, node_id: str, data: NodeUpdate) -> CanvasNode:
    """Update a node in a canvas."""
    # In production, this would update the node in the database
    now = datetime.utcnow()

    # Simulated update response
    node = CanvasNode(
        id=node_id,
        type=data.type or "unknown",
        position=data.position or {"x": 0, "y": 0},
        size=data.size or {"width": 200, "height": 100},
        data=data.data or {},
        metadata={
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
            "created_by": "system",
            "version": 1,
        },
    )

    logger.info("Node updated", canvas_id=canvas_id, node_id=node_id)
    return node


@router.delete("/{canvas_id}/{node_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_node(canvas_id: str, node_id: str) -> None:
    """Delete a node from a canvas."""
    logger.info("Node deleted", canvas_id=canvas_id, node_id=node_id)

