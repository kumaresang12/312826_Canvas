from datetime import datetime, timezone
from typing import Optional, List
import uuid
from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import Column
from sqlalchemy.dialects.postgresql import JSONB, TIMESTAMP


# UUID Helper
def generate_uuid():
    return uuid.uuid4()

# --------------------
# Base Model with Audit
# --------------------
class Tenant(SQLModel, table=True):
    __tablename__: str = "tenants"
    tenant_id: str = Field(primary_key=True, max_length=255)
    name: str = Field(max_length=255)
    region: Optional[str] = Field(default=None, max_length=100)
    
    projects: List["Project"] = Relationship(back_populates="tenant")

class User(SQLModel, table=True):
    __tablename__: str = "users"
    user_id: str = Field(primary_key=True, max_length=255)
    email: str = Field(max_length=255)
    display_name: Optional[str] = Field(default=None, max_length=255)

# --------------------
# Project Core
# --------------------
class Project(SQLModel, table=True):
    __tablename__: str = "projects"
    project_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    tenant_id: Optional[str] = Field(foreign_key="tenants.tenant_id")
    title: str = Field(max_length=255)
    classification: Optional[str] = Field(default=None, max_length=100)
    current_version: int = Field(default=1)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    deleted_at: Optional[datetime] = Field(default=None, sa_column=Column(TIMESTAMP(timezone=True)))

    tenant: Optional[Tenant] = Relationship(back_populates="projects")
    journeys: List["Journey"] = Relationship(back_populates="project")
    chats: List["ChatSession"] = Relationship(back_populates="project")

class ProjectVersion(SQLModel, table=True):
    __tablename__: str = "project_versions"
    version_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    version_number: int
    blocks_snapshot: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    change_summary: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    author_id: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

class Block(SQLModel, table=True):
    __tablename__: str = "blocks"
    block_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    type: Optional[str] = Field(default=None, max_length=100)
    content: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    position: Optional[int] = Field(default=None)
    author_id: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

# --------------------
# Journeys
# --------------------
class Journey(SQLModel, table=True):
    __tablename__: str = "journeys"
    journey_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    status: Optional[str] = Field(default=None, max_length=50)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

    project: Optional[Project] = Relationship(back_populates="journeys")
    drafts: List["JourneyDraft"] = Relationship(back_populates="journey")

class JourneyDraft(SQLModel, table=True):
    __tablename__: str = "journey_drafts"
    draft_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: Optional[uuid.UUID] = Field(foreign_key="journeys.journey_id")
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    user_id: Optional[str] = Field(foreign_key="users.user_id")
    flow_json: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    flow_metadata: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    version: Optional[int] = Field(default=None)
    status: Optional[str] = Field(default=None, max_length=50)
    is_auto_save: bool = Field(default=False)
    locked_by: Optional[str] = Field(default=None, max_length=255)
    lock_expires_at: Optional[datetime] = Field(default=None, sa_column=Column(TIMESTAMP(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    
    journey: Optional[Journey] = Relationship(back_populates="drafts")

class JourneyVersion(SQLModel, table=True):
    __tablename__: str = "journey_versions"
    journey_version_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: Optional[uuid.UUID] = Field(foreign_key="journeys.journey_id")
    version_number: Optional[int] = Field(default=None)
    snapshot_json: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    parent_version_id: Optional[uuid.UUID] = Field(default=None, foreign_key="journey_versions.journey_version_id")
    created_by: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

# --------------------
# Chat & Conversation
# --------------------
class ChatSession(SQLModel, table=True):
    __tablename__: str = "chat_sessions"
    chat_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    tenant_id: Optional[str] = Field(foreign_key="tenants.tenant_id")
    user_id: Optional[str] = Field(foreign_key="users.user_id")
    status: Optional[str] = Field(default=None, max_length=50)
    memory_id: Optional[uuid.UUID] = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    last_activity_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

    project: Optional[Project] = Relationship(back_populates="chats")
    messages: List["ConversationHistory"] = Relationship(back_populates="chat")

class ConversationHistory(SQLModel, table=True):
    __tablename__: str = "conversation_history"
    message_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    chat_id: Optional[uuid.UUID] = Field(foreign_key="chat_sessions.chat_id")
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    tenant_id: Optional[str] = Field(foreign_key="tenants.tenant_id")
    role: Optional[str] = Field(default=None, max_length=50)
    content: Optional[str] = Field(default=None) # Text content relies on `content` being simple text in Postgres schema too
    model_used: Optional[str] = Field(default=None, max_length=100)
    token_count: Optional[int] = Field(default=None)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

    chat: Optional[ChatSession] = Relationship(back_populates="messages")
    visualizations: List["Visualization"] = Relationship(back_populates="message")

class Visualization(SQLModel, table=True):
    __tablename__: str = "visualizations"
    visualization_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    message_id: Optional[uuid.UUID] = Field(foreign_key="conversation_history.message_id")
    visualization_type: str = Field(max_length=50)
    data: dict = Field(sa_column=Column(JSONB, nullable=False))
    raw_output: dict = Field(sa_column=Column(JSONB, nullable=False))
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

    message: Optional[ConversationHistory] = Relationship(back_populates="visualizations")

# --------------------
# Ops
# --------------------
class LLMAction(SQLModel, table=True):
    __tablename__: str = "llm_actions"
    action_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(foreign_key="projects.project_id")
    user_id: Optional[str] = Field(foreign_key="users.user_id")
    action_type: Optional[str] = Field(default=None, max_length=100)
    status: Optional[str] = Field(default=None, max_length=50)
    diff_preview: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    raw_output: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    token_count: Optional[int] = Field(default=None)
    model_used: Optional[str] = Field(default=None, max_length=100)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    applied_at: Optional[datetime] = Field(default=None, sa_column=Column(TIMESTAMP(timezone=True)))
