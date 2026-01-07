"""
Connections API Endpoints
"""

from datetime import datetime
from uuid import uuid4

import structlog
from fastapi import APIRouter, HTTPException, status

from reinvention_ai_canvas_backend.models.connections import (
    Connection,
    ConnectionCreate,
)

logger = structlog.get_logger(__name__)
router = APIRouter()


@router.post("/{canvas_id}", response_model=Connection, status_code=status.HTTP_201_CREATED)
async def create_connection(canvas_id: str, data: ConnectionCreate) -> Connection:
    """Create a new connection in a canvas."""
    now = datetime.utcnow()
    connection = Connection(
        id=str(uuid4()),
        source_node_id=data.source_node_id,
        source_port_id=data.source_port_id,
        target_node_id=data.target_node_id,
        target_port_id=data.target_port_id,
        metadata={
            "created_at": now.isoformat(),
            "label": data.label,
        },
    )

    logger.info(
        "Connection created",
        canvas_id=canvas_id,
        connection_id=connection.id,
        source=data.source_node_id,
        target=data.target_node_id,
    )
    return connection


@router.delete("/{canvas_id}/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_connection(canvas_id: str, connection_id: str) -> None:
    """Delete a connection from a canvas."""
    logger.info("Connection deleted", canvas_id=canvas_id, connection_id=connection_id)

