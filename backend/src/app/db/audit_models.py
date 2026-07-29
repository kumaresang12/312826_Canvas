import uuid
from datetime import datetime
from typing import Optional

import sqlalchemy as sa

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Text,
    TIMESTAMP,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase

# Isolated metadata registry — must NOT share with SQLModel.metadata used by the
# primary DB. Keeping them separate ensures autogenerate for each DB only sees
# its own tables and never emits DROP TABLE for the other DB's tables.
audit_metadata = MetaData()


class AuditBase(DeclarativeBase):
    metadata = audit_metadata


class AgentAudit(AuditBase):
    """Exact copy of the primary 'agent' table living in the audit database.

    Table name is 'agent' to match the primary DB schema exactly.
    Foreign keys to tenant/user are omitted — those tables don't exist here.
    """

    __tablename__ = "agent"
    __table_args__ = (
        CheckConstraint(
            "status IN ('CREATING','PREPARING','PREPARED','NOT_PREPARED','FAILED','UPDATING','DELETING','PUBLISHED')",
            name="agent_status_check",
        ),
    )

    agent_id: uuid.UUID = Column(UUID(as_uuid=True), primary_key=True)
    tenant_id: str = Column(String(255), nullable=False)
    user_id: str = Column(String(255), nullable=False)

    # Identity
    name: str = Column(String(255), nullable=False)
    icon: Optional[str] = Column(String(100), nullable=True)
    description: Optional[str] = Column(Text, nullable=True)

    # Extended metadata
    domain: Optional[str] = Column(Text, nullable=True)
    environment: Optional[str] = Column(Text, nullable=True)
    business_goal: Optional[str] = Column(Text, nullable=True)
    target_audience: Optional[str] = Column(Text, nullable=True)
    agent_pattern: Optional[str] = Column(String(200), nullable=True)
    agent_users: Optional[list] = Column(JSONB, nullable=True)
    success_metrics: Optional[list] = Column(JSONB, nullable=True)

    # Instructions
    instructions: Optional[str] = Column(Text, nullable=True)
    instruction_template: Optional[str] = Column(String(100), nullable=True)

    # Prompt configuration
    tone: Optional[str] = Column(String(100), nullable=True)
    style: Optional[str] = Column(String(100), nullable=True)
    effective_instructions: Optional[str] = Column(Text, nullable=True)
    prompt_health: Optional[dict] = Column(JSONB, nullable=True)

    # Protocol / Intelligence
    protocol: Optional[str] = Column(String(100), nullable=True)
    model: Optional[str] = Column(String(100), nullable=True)

    # Knowledge & Tools
    knowledge_files: Optional[list] = Column(JSONB, nullable=True)
    tools: Optional[list] = Column(JSONB, nullable=True)

    # EM Collection
    collection_id: Optional[str] = Column(String(255), nullable=True)
    collection_status: Optional[str] = Column(String(50), nullable=True)

    # Build reference
    build_id: Optional[str] = Column(String(255), nullable=True)

    # Catalog & ROI metadata
    catalog_config: Optional[dict] = Column(JSONB, nullable=True)
    source_config: Optional[dict] = Column(JSONB, nullable=True)

    # Build pipeline output
    runtime_config: Optional[dict] = Column(JSONB, nullable=True)
    deploy_url: Optional[str] = Column(String(500), nullable=True)
    test_result: Optional[dict] = Column(JSONB, nullable=True)
    build_error: Optional[str] = Column(Text, nullable=True)

    # Lifecycle
    status: str = Column(String(50), nullable=False, server_default="NOT_PREPARED")
    created_at: datetime = Column(TIMESTAMP(timezone=True), nullable=False)
    updated_at: Optional[datetime] = Column(TIMESTAMP(timezone=True), nullable=True)
    deleted_at: Optional[datetime] = Column(TIMESTAMP(timezone=True), nullable=True)
    is_deleted: bool = Column(Boolean, nullable=False, server_default="false")


class AgentAuditEvents(AuditBase):
    """Append-only audit event log.

    Append-only enforcement (triggers blocking UPDATE/DELETE) is applied in the
    migration via op.execute() — not here — so it's enforced at the DB level
    regardless of ORM usage.
    """

    __tablename__ = "agent_audit_events"
    __table_args__ = (
        Index("idx_aae_agent", "agent_id", "occurred_at", postgresql_where=sa.text("agent_id IS NOT NULL")),
        Index("idx_aae_owner", "owner_id", "occurred_at", postgresql_where=sa.text("owner_id IS NOT NULL")),
        Index("idx_aae_payload", "payload", postgresql_using="gin"),
        Index("idx_aae_project_time", "tenant_id", "project_id", "occurred_at", postgresql_where=sa.text("tenant_id IS NOT NULL AND project_id IS NOT NULL")),
        Index("idx_aae_session", "session_id", "sequence_num", postgresql_where=sa.text("session_id IS NOT NULL")),
        Index("idx_aae_tenant_time", "tenant_id", "occurred_at", postgresql_where=sa.text("tenant_id IS NOT NULL")),
        Index("idx_aae_type", "event_type", "occurred_at"),
        Index("idx_aae_user", "user_uid", "occurred_at", postgresql_where=sa.text("user_uid IS NOT NULL")),
    )

    event_id: uuid.UUID = Column(UUID(as_uuid=True), primary_key=True)
    occurred_at: datetime = Column(
        TIMESTAMP(timezone=True), nullable=False, server_default="now()"
    )
    event_type: str = Column(Text, nullable=False)
    tenant_id: Optional[str] = Column(String(255), nullable=True)
    project_id: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    owner_id: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    user_uid: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    actor_id: Optional[str] = Column(Text, nullable=True)
    actor_type: Optional[str] = Column(Text, nullable=True)
    agent_id: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    session_id: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    task_id: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    sequence_num: Optional[int] = Column(Integer, nullable=True)
    parent_event_id: Optional[uuid.UUID] = Column(UUID(as_uuid=True), nullable=True)
    duration_ms: Optional[int] = Column(Integer, nullable=True)
    working_dir: Optional[str] = Column(Text, nullable=True)
    environment: Optional[str] = Column(Text, nullable=True, server_default="'sandbox'")
    payload: dict = Column(JSONB, nullable=False, server_default="'{}'")
    metadata_col: dict = Column("metadata", JSONB, nullable=False, server_default="'{}'")
    reasoning: Optional[str] = Column(Text, nullable=True)
    artifact_hash: Optional[str] = Column(Text, nullable=True)
    previous_hash: Optional[str] = Column(Text, nullable=True)


class AgentFileAudit(AuditBase):
    """Tracks files uploaded to EM collections for an agent."""

    __tablename__ = "agent_files"

    file_id: str = Column(String(255), primary_key=True)
    upload_id: Optional[str] = Column(String(255), nullable=True)
    collection_id: Optional[str] = Column(String(255), nullable=True)
    agent_id: Optional[uuid.UUID] = Column(
        UUID(as_uuid=True), ForeignKey("agent.agent_id"), nullable=True
    )
    status: Optional[str] = Column(String(50), nullable=True, server_default="Draft")
    failure_reason: Optional[str] = Column(Text, nullable=True)
    file_name: Optional[str] = Column(String(500), nullable=True)
    file_size: Optional[int] = Column(Integer, nullable=True)
    content_type: Optional[str] = Column(String(255), nullable=True)
    created_at: datetime = Column(TIMESTAMP(timezone=True), nullable=False)