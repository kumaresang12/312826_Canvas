from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class AgentResponse(BaseModel):
    agent_id: UUID
    tenant_id: str
    user_id: str
    name: str
    icon: str | None = None
    description: str | None = None
    instructions: str | None = None
    instruction_template: str | None = None
    protocol: str | None = None
    model: str | None = None
    knowledge_files: list[Any] | None = None
    tools: list[Any] | None = None
    build_id: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime | None = None
