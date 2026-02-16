
from datetime import datetime, timezone
from typing import Optional, List
import uuid
from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import Column, TIMESTAMP, ForeignKey, CheckConstraint, text
from sqlalchemy.dialects.postgresql import JSONB


# UUID Helper
def generate_uuid():
    return uuid.uuid4()


# --------------------
# Base Model with Audit
# --------------------

class Tenant(SQLModel, table=True):
    __tablename__: str = "tenant"

    tenant_id: str = Field(primary_key=True, max_length=255)
    name: str = Field(nullable=False, max_length=255)
    region: Optional[str] = Field(default=None)

    projects: List["Project"] = Relationship(back_populates="tenant")


class User(SQLModel, table=True):
    __tablename__: str = "user"

    user_id: str = Field(primary_key=True, max_length=255)
    email: str = Field(
        nullable=False,
        sa_column_kwargs={"unique": True}
    )
    display_name: Optional[str] = Field(default=None)


# --------------------
# Project Core
# --------------------

class Project(SQLModel, table=True):
    __tablename__: str = "project"

    project_id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True
    )
    tenant_id: str = Field(
        sa_column=Column(
            ForeignKey("tenant.tenant_id"),
            nullable=False
        )
    )
    title: Optional[str] = Field(default=None)
    classification: Optional[str] = Field(default=None)
    current_version: int = Field(
        default=0,
        sa_column_kwargs={"server_default": text("0")}
    )
    created_at: datetime = Field(
        sa_column=Column(
            TIMESTAMP,
            server_default=text("now()")
        )
    )
    updated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP)
    )
    deleted_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP)
    )

    tenant: Optional["Tenant"] = Relationship(back_populates="projects")
    journeys: List["Journey"] = Relationship(back_populates="project")
    chats: List["ChatSession"] = Relationship(back_populates="project")


class ProjectVersion(SQLModel, table=True):
    __tablename__: str = "project_version"

    version_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="project.project_id")
    version_number: int
    blocks_snapshot: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    change_summary: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    author_id: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )


class Block(SQLModel, table=True):
    __tablename__: str = "block"

    block_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="project.project_id")
    type: Optional[str] = Field(default=None, max_length=100)
    content: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    position: Optional[int] = Field(default=None)
    author_id: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )


# --------------------
# Journeys
# --------------------

class Journey(SQLModel, table=True):
    __tablename__: str = "journey"

    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED')",
            name="journey_status_check"
        ),
    )

    journey_id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True
    )
    project_id: uuid.UUID = Field(
        sa_column=Column(
            ForeignKey("project.project_id", ondelete="CASCADE"),
            nullable=False
        )
    )
    status: str = Field(nullable=False)
    created_at: datetime = Field(
        sa_column=Column(
            TIMESTAMP,
            server_default=text("now()")
        )
    )
    updated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP)
    )

    project: Optional["Project"] = Relationship(back_populates="journeys")
    drafts: List["JourneyDraft"] = Relationship(back_populates="journey")
    chat_sessions: List["JourneyChatSession"] = Relationship(back_populates="journey")


class JourneyChatSession(SQLModel, table=True):
    __tablename__: str = "journey_chat_session"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: Optional[uuid.UUID] = Field(foreign_key="journey.journey_id")
    project_id: uuid.UUID = Field(foreign_key="project.project_id")
    user_id: str = Field(max_length=255)
    chat_id: uuid.UUID = Field(foreign_key="chat_session.chat_id")
    status: str = Field(max_length=50)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    last_activity_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    journey: Optional["Journey"] = Relationship(back_populates="chat_sessions")
    chat_session: Optional["ChatSession"] = Relationship()


class JourneyDraft(SQLModel, table=True):
    __tablename__: str = "journey_draft"

    draft_id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True
    )
    journey_id: uuid.UUID = Field(
        sa_column=Column(
            ForeignKey("journey.journey_id", ondelete="CASCADE"),
            nullable=False
        )
    )
    project_id: uuid.UUID = Field(
        sa_column=Column(
            ForeignKey("project.project_id"),
            nullable=False
        )
    )
    user_id: Optional[str] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("user.user_id")
        )
    )
    flow_json: dict = Field(
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb")
        )
    )
    flow_metadata: dict = Field(
        sa_column=Column(
            JSONB,
            server_default=text("'{}'::jsonb")
        )
    )
    version: int = Field(
        default=1,
        sa_column_kwargs={"server_default": text("1")}
    )
    status: Optional[str] = Field(
        default="ACTIVE",
        sa_column_kwargs={"server_default": text("'ACTIVE'")}
    )
    is_auto_save: bool = Field(
        default=True,
        sa_column_kwargs={"server_default": text("true")}
    )
    locked_by: Optional[str] = Field(default=None)
    lock_expires_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP)
    )
    updated_at: datetime = Field(
        sa_column=Column(
            TIMESTAMP,
            server_default=text("now()")
        )
    )

    journey: Optional["Journey"] = Relationship(back_populates="drafts")


class JourneyVersion(SQLModel, table=True):
    __tablename__: str = "journey_version"

    journey_version_id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True
    )
    journey_id: uuid.UUID = Field(
        sa_column=Column(
            ForeignKey("journey.journey_id", ondelete="CASCADE"),
            nullable=False
        )
    )
    version_number: int = Field(nullable=False)
    snapshot_json: dict = Field(
        sa_column=Column(
            JSONB,
            nullable=False
        )
    )
    parent_version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("journey_version.journey_version_id")
        )
    )
    created_by: Optional[str] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("user.user_id")
        )
    )
    created_at: datetime = Field(
        sa_column=Column(
            TIMESTAMP,
            server_default=text("now()")
        )
    )


# --------------------
# Chat & Conversation
# --------------------

class ChatSession(SQLModel, table=True):
    __tablename__: str = "chat_session"

    chat_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: uuid.UUID = Field(foreign_key="project.project_id")
    tenant_id: str = Field(foreign_key="tenant.tenant_id", max_length=255)
    user_id: str = Field(max_length=255)
    title: Optional[str] = Field(default="Technology Reinvention", max_length=255)
    status: str = Field(max_length=50)
    memory_id: Optional[uuid.UUID] = Field(default=None)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    last_activity_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    project: Optional["Project"] = Relationship(back_populates="chats")
    messages: List["ConversationHistory"] = Relationship(back_populates="chat")


class ConversationHistory(SQLModel, table=True):
    __tablename__: str = "conversation_history"

    message_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    chat_id: uuid.UUID = Field(foreign_key="chat_session.chat_id")
    project_id: uuid.UUID = Field(foreign_key="project.project_id")
    tenant_id: str = Field(foreign_key="tenant.tenant_id", max_length=255)
    role: str = Field(max_length=50)
    content: str
    raw_content: Optional[str] = Field(default=None)
    type: str = Field(max_length=50, default="chatMessage")
    model_used: Optional[str] = Field(default=None, max_length=100)
    token_count: Optional[int] = Field(default=None)
    minio_bucket_name: Optional[str] = Field(default=None, max_length=255)
    document_path: Optional[str] = Field(default=None, max_length=1024)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    chat: Optional["ChatSession"] = Relationship(back_populates="messages")
    visualizations: List["Visualization"] = Relationship(back_populates="message")


class Visualization(SQLModel, table=True):
    __tablename__: str = "visualization"

    visualization_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    message_id: Optional[uuid.UUID] = Field(foreign_key="conversation_history.message_id")
    journey_id: Optional[uuid.UUID] = Field(foreign_key="journey.journey_id", default=None)
    step_id: Optional[uuid.UUID] = Field(default=None)
    visualization_type: str = Field(max_length=50)
    data: dict = Field(sa_column=Column(JSONB, nullable=False))
    raw_output: dict = Field(sa_column=Column(JSONB, nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    message: Optional["ConversationHistory"] = Relationship(back_populates="visualizations")


# --------------------
# Ops
# --------------------

class LLMAction(SQLModel, table=True):
    __tablename__: str = "llm_action"

    action_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="project.project_id")
    user_id: Optional[str] = Field(foreign_key="user.user_id")
    action_type: Optional[str] = Field(default=None, max_length=100)
    status: Optional[str] = Field(default=None, max_length=50)
    diff_preview: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    raw_output: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    token_count: Optional[int] = Field(default=None)
    model_used: Optional[str] = Field(default=None, max_length=100)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    applied_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True))
    )
 