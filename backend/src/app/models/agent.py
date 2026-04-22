from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class AgentToolInput(BaseModel):
    tool_id: str
    tool_name: str


class AgentKnowledgeFileMetadata(BaseModel):
    filename: str
    content_type: str
    size_bytes: int
    minio_bucket_name: str
    minio_object_path: str


class AgentCreateRequest(BaseModel):
    name: str
    description: str
    icon: str
    instructions: str
    instruction_template: str
    protocol: str
    model: str
    knowledge_files: list[AgentKnowledgeFileMetadata] = Field(default_factory=list)
    tools: list[AgentToolInput] = Field(default_factory=list)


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
    knowledge_files: list[AgentKnowledgeFileMetadata] | None = None
    tools: list[AgentToolInput] | None = None
    build_id: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime | None = None
