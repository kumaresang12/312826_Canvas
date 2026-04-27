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


class AgentPreviewMessage(BaseModel):
    role: str   # "user" | "assistant"
    content: str


class AgentPreviewRequest(BaseModel):
    message: str
    model: str                                        # UI key e.g. "nova-pro"
    instructions: str | None = None
    history: list[AgentPreviewMessage] = Field(default_factory=list)


class AgentBuildRequest(BaseModel):
    name: str
    description: str | None = None
    icon: str | None = None
    instructions: str | None = None
    instruction_template: str | None = None
    model: str                                    # UI key e.g. "nova-pro", "claude-3-sonnet"
    protocol: str = "bedrock"
    tools: list[AgentToolInput] = Field(default_factory=list)
    test_query: str = "Hello, what can you help me with?"
    # Optional overrides — if blank, values from app settings are used
    bedrock_agent_role_arn: str | None = None
    aws_region: str | None = None


class AgentChatRequest(BaseModel):
    message: str
    session_id: str | None = None


class AgentExecuteRequest(BaseModel):
    message: str
    session_id: str | None = None


class AgentExecuteResponse(BaseModel):
    agent_id: str
    status: str                    # "success" | "failed"
    output: str
    execution_time: float
    error: str | None = None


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
    deploy_url: str | None = None
    runtime_config: dict | None = None
    test_result: dict | None = None
    build_error: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime | None = None
