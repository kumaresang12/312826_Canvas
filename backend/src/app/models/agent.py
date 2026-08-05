from datetime import datetime
from uuid import UUID
from typing import Optional

from pydantic import BaseModel, Field


class EnterpriseMemoryConfig(BaseModel):
    base_url: str
    tenant_id: str
    classification_context: str
    language: str = "en"
    collection_id: str = ""
    top_k: int = 10
    similarity_percentage: int = 60
    chunk_limit: int = 10
    ingestion_ids: list[str] = Field(default_factory=list)
    collection_id: str | None = None
    em_token_audience: str = "enterprise-memory-backend-core"


class AgentToolInput(BaseModel):
    tool_id: str
    tool_name: str


class AgentKnowledgeFileMetadata(BaseModel):
    filename: str | None = None
    content_type: str | None = None
    size_bytes: int | None = None
    minio_bucket_name: str | None = None
    minio_object_path: str | None = None
    ingestion_id: str | None = None
    collection_id: str | None = None


class AgentUserPermission(BaseModel):
    user_id: str
    permission: str             # "view" | "edit" | "admin"
    email: str | None = None
    name: str | None = None


class PromptHealthFlags(BaseModel):
    clarity: bool
    boundaries: bool
    escalation: bool
    tone: bool
    audience: bool


class PromptHealthRequest(BaseModel):
    instructions: str
    tone: str | None = None
    style: str | None = None


class PromptHealthResponse(BaseModel):
    score: float                # 0.0–10.0
    score_label: str            # "8/10"
    rating: str                 # "Strong" | "Moderate" | "Weak"
    flags: PromptHealthFlags
    effective_instructions: str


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
    # Extended metadata (optional — same fields as AgentBuildRequest / Studio create)
    domain: str | None = None
    environment: str | None = None
    business_goal: str | None = None
    target_audience: str | None = None
    agent_pattern: str | None = None
    agent_users: list[AgentUserPermission] = Field(default_factory=list)
    success_metrics: list[str] = Field(default_factory=list)
    # Prompt configuration
    tone: str | None = None
    style: str | None = None


class AgentPreviewMessage(BaseModel):
    role: str   # "user" | "assistant"
    content: str


class AgentPreviewRequest(BaseModel):
    message: str
    model: str                                        # UI key e.g. "nova-pro"
    instructions: str | None = None
    history: list[AgentPreviewMessage] = Field(default_factory=list)


class AgentBuildRequest(BaseModel):
    agent_id: str | None = None
    name: str
    description: str | None = None
    icon: str | None = None
    instructions: str | None = None
    instruction_template: str | None = None
    model: str                                    # UI key e.g. "nova-pro", "claude-3-sonnet"
    protocol: str = "a2a"
    tools: list[AgentToolInput] = Field(default_factory=list)
    test_query: str = "Hello, what can you help me with?"
    # Optional overrides — if blank, values from app settings are used
    bedrock_agent_role_arn: str | None = None
    aws_region: str | None = None
    em_config: EnterpriseMemoryConfig | None = None
    knowledge_files_metadata: list[AgentKnowledgeFileMetadata] = Field(default_factory=list)
    catalog_config: dict | None = None
    # Extended metadata
    domain: str | None = None
    environment: str | None = None
    business_goal: str | None = None
    target_audience: str | None = None
    agent_pattern: str | None = None
    agent_users: list[AgentUserPermission] = Field(default_factory=list)
    success_metrics: list[str] = Field(default_factory=list)
    # Prompt configuration
    tone: str | None = None
    style: str | None = None
    effective_instructions: str | None = None
    prompt_health: dict | None = None


class AgentHttpAuth(BaseModel):
    type: str = "none"           # none | api_key | bearer | oauth2 | aws_sigv4 | gcp_adc
    # bearer
    token: str | None = None
    # api_key
    api_key: str | None = None
    header_name: str = "x-api-key"
    # oauth2 (client credentials)
    token_url: str | None = None
    client_id: str | None = None
    client_secret: str | None = None
    scopes: list[str] = Field(default_factory=list)
    # aws_sigv4
    region: str | None = None
    service: str = "execute-api"
    # gcp_adc
    gcp_scopes: list[str] = Field(default_factory=list)
    # Values may reference env vars as ${ENV_VAR_NAME}


class AgentHttpConfig(BaseModel):
    url: str
    http_method: str = "POST"
    auth: AgentHttpAuth = Field(default_factory=AgentHttpAuth)
    headers: dict[str, str] = Field(default_factory=dict)
    timeout: int = 60
    # Field name in the request body that receives the user message
    message_field: str = "message"
    # Field name in the JSON response that contains the agent's reply
    response_field: str = "response"
    # Optional payload template with {{field}} placeholders (same as POC)
    payload_template: dict | None = None
    # Optional input_schema (same format as POC) for field defaults
    input_schema: dict | None = None


class AgentRegisterHttpRequest(BaseModel):
    name: str
    description: str | None = None
    icon: str | None = None
    instructions: str | None = None
    instruction_template: str | None = None
    http_config: AgentHttpConfig


class AgentChatMessage(BaseModel):
    role: str   # "user" | "assistant"
    content: str


class AgentChatRequest(BaseModel):
    message: str
    session_id: str | None = None
    a2a_context_id: str | None = None
    history: list[AgentChatMessage] = Field(default_factory=list)


class AgentExecuteRequest(BaseModel):
    message: str
    session_id: str | None = None


class AgentExecuteResponse(BaseModel):
    agent_id: str
    status: str                    # "success" | "failed"
    output: str
    execution_time: float
    error: str | None = None
    tool_calls: list | None = None
    guardrails: dict | None = None


class AgentUpdateRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    icon: str | None = None
    instructions: str | None = None
    instruction_template: str | None = None
    model: str | None = None
    protocol: str | None = None
    catalog_config: dict | None = None
    knowledge_files: list[AgentKnowledgeFileMetadata] | None = None
    # Extended metadata
    domain: str | None = None
    environment: str | None = None
    business_goal: str | None = None
    target_audience: str | None = None
    agent_pattern: str | None = None
    agent_users: list[AgentUserPermission] | None = None
    success_metrics: list[str] | None = None
    # Prompt configuration
    tone: str | None = None
    style: str | None = None
    effective_instructions: str | None = None
    prompt_health: dict | None = None


class AgentResponse(BaseModel):
    agent_id: UUID
    tenant_id: str
    user_id: str
    name: str
    icon: str | None = None
    description: str | None = None
    # Extended metadata
    domain: str | None = None
    environment: str | None = None
    business_goal: str | None = None
    target_audience: str | None = None
    agent_pattern: str | None = None
    agent_users: list[AgentUserPermission] | None = None
    success_metrics: list[str] | None = None
    # Instructions
    instructions: str | None = None
    instruction_template: str | None = None
    # Prompt configuration
    tone: str | None = None
    style: str | None = None
    effective_instructions: str | None = None
    prompt_health: dict | None = None
    # Runtime
    protocol: str | None = None
    model: str | None = None
    knowledge_files: list[AgentKnowledgeFileMetadata] | None = None
    tools: list[AgentToolInput] | None = None
    build_id: str | None = None
    deploy_url: str | None = None
    runtime_config: dict | None = None
    source_config: dict | None = None
    test_result: dict | None = None
    build_error: str | None = None
    catalog_config: dict | None = None
    # EM Collection
    collection_id: str | None = None
    collection_status: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime | None = None


class AgentFileResponse(BaseModel):
    file_id: str | None = None
    collection_id: str | None = None
    agent_id: str | None = None
    status: str | None = None
    failure_reason: str | None = None
    file_name: str | None = None
    file_size: int | None = None
    content_type: str | None = None
    created_at: datetime


class KnowledgeFileUploadFileMeta(BaseModel):
    file_name: str
    object_path: str
    size: int
    content_type: str
    file_id: str | None = None
    status: str | None = None
    failure_reason: str | None = None


class KnowledgeFileUploadResponse(BaseModel):
    collection_id: str
    upload_id: str | None = None
    agent_id: str
    collection_status: str
    bucket: str
    files: list[KnowledgeFileUploadFileMeta]


class CollectionFileStatus(BaseModel):
    file_id: str | None = None
    upload_id: str | None = None
    file_name: str | None = None
    status: str | None = None
    failure_reason: str | None = None


class CollectionStatusResponse(BaseModel):
    agent_id: str
    collection_id: str
    collection_status: str | None = None
    files: list[CollectionFileStatus]
