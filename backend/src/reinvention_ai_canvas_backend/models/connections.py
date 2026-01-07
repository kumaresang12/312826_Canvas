"""Connection Models."""

from typing import Any

from pydantic import BaseModel


class ConnectionCreate(BaseModel):
    """Request model for creating a connection."""

    source_node_id: str
    source_port_id: str
    target_node_id: str
    target_port_id: str
    label: str | None = None


class Connection(BaseModel):
    """Connection model."""

    id: str
    source_node_id: str
    source_port_id: str
    target_node_id: str
    target_port_id: str
    metadata: dict[str, Any] = {}

