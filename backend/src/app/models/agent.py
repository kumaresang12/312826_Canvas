from datetime import datetime
from enum import Enum
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class AgentLifecycleStatus(str, Enum):
    """Identity lifecycle state (distinct from the build `status` enum)."""

    active = "active"
    suspended = "suspended"
    decommissioned = "decommissioned"


def _reject_wildcard_permissions(permissions: list[str]) -> list[str]:
    for perm in permissions:
        if "*" in perm:
            raise ValueError(f"wildcard permissions are not allowed: {perm!r}")
    return permissions


class AgentIdentity(BaseModel):
    """Validated agent identity record (RIAI-6196). Mirrors the persisted columns."""

    public_id: str | None = Field(default=None, pattern=r"^agt_[0-9A-HJKMNP-TV-Z]{26}$")
    name: str
    agent_type: str | None = None
    owner_id: str | None = None
    team: str | None = None
    model: str | None = None
    lifecycle_status: AgentLifecycleStatus = AgentLifecycleStatus.active
    permissions: list[str] = Field(default_factory=list)
    expires_at: datetime | None = None
    agent_metadata: dict = Field(default_factory=dict)

    @field_validator("permissions")
    @classmethod
    def _no_wildcards(cls, value: list[str]) -> list[str]:
        return _reject_wildcard_permissions(value)


class EnterpriseMemoryConfig(BaseModel):
    base_url: str
    tenant_id: str
    classification_context: str
    language: str = "en"
    similarity_percentage: int = 60
    chunk_limit: int = 10
    ingestion_ids: list[str] = Field(default_factory=list)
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


class AgentIdentityInput(BaseModel):
    """Optional agent-identity attributes accepted on create/build (RIAI-6196)."""

    agent_type: str | None = None
    owner_id: str | None = None
    team: str | None = None
    permissions: list[str] = Field(default_factory=list)
    expires_at: datetime | None = None
    agent_metadata: dict = Field(default_factory=dict)

    @field_validator("permissions")
    @classmethod
    def _no_wildcards(cls, value: list[str]) -> list[str]:
        return _reject_wildcard_permissions(value)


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
    # Agent identity (RIAI-6196)
    agent_type: str | None = None
    owner_id: str | None = None
    team: str | None = None
    permissions: list[str] = Field(default_factory=list)
    expires_at: datetime | None = None
    agent_metadata: dict = Field(default_factory=dict)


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
    em_config: EnterpriseMemoryConfig | None = None
    knowledge_files_metadata: list[AgentKnowledgeFileMetadata] = Field(default_factory=list)
    catalog_config: dict | None = None
    # Agent identity (RIAI-6196)
    agent_type: str | None = None
    owner_id: str | None = None
    team: str | None = None
    permissions: list[str] = Field(default_factory=list)
    expires_at: datetime | None = None
    agent_metadata: dict = Field(default_factory=dict)

    @field_validator("permissions")
    @classmethod
    def _no_wildcards(cls, value: list[str]) -> list[str]:
        return _reject_wildcard_permissions(value)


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


class AgentLifecycleActionRequest(BaseModel):
    """Body for suspend/reinstate/decommission lifecycle actions (RIAI-6196)."""

    reason: str | None = None


class AgentCredentialActionRequest(BaseModel):
    """Body for credential issue/rotate/revoke actions (RIAI-6196, Phase 4)."""

    ttl_hours: int | None = None
    grace_minutes: int | None = None
    reason: str | None = None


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
    # Agent identity (RIAI-6196). Lifecycle transitions use dedicated endpoints, not this.
    agent_type: str | None = None
    team: str | None = None
    permissions: list[str] | None = None
    expires_at: datetime | None = None
    agent_metadata: dict | None = None

    @field_validator("permissions")
    @classmethod
    def _no_wildcards(cls, value: list[str] | None) -> list[str] | None:
        return _reject_wildcard_permissions(value) if value is not None else None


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
    # Agent identity (RIAI-6196)
    public_id: str | None = None
    owner_id: str | None = None
    team: str | None = None
    agent_type: str | None = None
    permissions: list[str] | None = None
    expires_at: datetime | None = None
    lifecycle_status: str | None = None
    agent_metadata: dict | None = None
    knowledge_files: list[AgentKnowledgeFileMetadata] | None = None
    tools: list[AgentToolInput] | None = None
    build_id: str | None = None
    deploy_url: str | None = None
    runtime_config: dict | None = None
    source_config: dict | None = None
    test_result: dict | None = None
    build_error: str | None = None
    catalog_config: dict | None = None
    status: str
    created_at: datetime
    updated_at: datetime | None = None
