from datetime import datetime, timezone
from typing import Any, Optional, List
import uuid
from sqlmodel import SQLModel, Field, Relationship
from sqlalchemy import Column, Index, TIMESTAMP, ForeignKey, CheckConstraint, UniqueConstraint, String, Text, text, Boolean, ForeignKeyConstraint, Integer
from sqlalchemy.dialects.postgresql import JSONB, UUID as PG_UUID
from pydantic import model_validator
from sqlalchemy.orm import declared_attr


# UUID Helper
def generate_uuid():
    return uuid.uuid4()


# --------------------
# Base Models
# --------------------

class Tenant(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "tenant"

    tenant_id: str = Field(primary_key=True, max_length=255)
    name: Optional[str] = Field(default=None, max_length=255)
    region: Optional[str] = Field(default=None)

    projects: List["Project"] = Relationship(back_populates="tenant")
    chat_sessions: List["ChatSession"] = Relationship(back_populates="tenant")
    journeys: List["Journey"] = Relationship(back_populates="tenant")
    actions: List["LLMAction"] = Relationship(back_populates="tenant")


class User(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "user"

    user_id: str = Field(primary_key=True, max_length=255)
    tenant_id: str = Field(primary_key=True, foreign_key="tenant.tenant_id", max_length=255)
    name: Optional[str] = Field(default=None, max_length=255)
    email: Optional[str] = Field(default=None, max_length=255)
    preferred_username: Optional[str] = Field(default=None, max_length=255)
    given_name: Optional[str] = Field(default=None, max_length=255)
    family_name: Optional[str] = Field(default=None, max_length=255)
    roles: List[str] = Field(default_factory=list, sa_column=Column(JSONB))
    email_verified: bool = Field(default=False)
    region: Optional[str] = Field(default=None, max_length=50)
    display_name: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc), sa_column=Column(TIMESTAMP(timezone=True)))

# class User(SQLModel, table=True):
#     @declared_attr.directive
#     def __tablename__(cls) -> str:
#         return "user"

#     user_id: str = Field(primary_key=True, max_length=255)
#     email: str = Field(nullable=False, sa_column_kwargs={"unique": True})
#     display_name: Optional[str] = Field(default=None)

# --------------------
# Project Core
# --------------------

class Project(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "project"
    __table_args__ = (
        UniqueConstraint("tenant_id", "title", name="uq_project_title_per_tenant"),
        ForeignKeyConstraint(["tenant_id", "user_id"], ["user.tenant_id", "user.user_id"]),
        ForeignKeyConstraint(["tenant_id", "created_by"], ["user.tenant_id", "user.user_id"]),
    )


    project_id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: str = Field(
         sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=False)
         )
    user_id: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    created_by: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    chat_session_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("chat_session.chat_id", ondelete="SET NULL"), nullable=True),
    )

    # MaintainingRequirement: 3-100 chars, validation, no spaces b/wn start & end
    project_name: str = Field(
        sa_column=Column("title", String(100), nullable=False, index=True),
        min_length=3,
        max_length=100,
        regex=r"^[a-zA-Z0-9._-]([a-zA-Z0-9._ -]*[a-zA-Z0-9._-])?$"
    )

    # Requirement: Create in "Draft" state
    status: str = Field(default="Draft", nullable=False)
    project_type: Optional[str] = Field(default=None)
    client: Optional[str] = Field(default=None)
    industry: list[str] = Field(sa_column=Column(JSONB), default_factory=list)
    team_members: list[dict] = Field(sa_column=Column(JSONB), default_factory=list)
    context: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True))
    models: list[str] = Field(sa_column=Column(JSONB), default_factory=list)
    agent_selection_policy: Optional[str] = Field(default=None)
    attachments: List[dict] = Field(sa_column=Column(JSONB), default_factory=list)
    
    description: Optional[str] = Field(default=None)
    project_start_date: Optional[datetime] = Field(default=None)
    project_end_date: Optional[datetime] = Field(default=None)
    em_project_id: str = Field(nullable=False, index=True)
    ingestion_id: list[str] = Field(sa_column=Column(JSONB), default_factory=list)
    
    classification: Optional[str] = Field(default=None)
    external_config: Optional[dict] = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
    )
    current_version: int = Field(default=0, sa_column_kwargs={"server_default": text("0")})
    created_at: datetime = Field(sa_column=Column(TIMESTAMP, server_default=text("now()")))
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    is_deleted: bool = Field(default=False, sa_column=Column(Boolean, nullable=False, server_default=text("false")))
    deleted_at: Optional[datetime] = Field(default=None)
    tenant: Optional["Tenant"] = Relationship(back_populates="projects")
    contexts: List["ProjectContext"] = Relationship(back_populates="project")

    versions: List["ProjectVersion"] = Relationship(back_populates="project")
    blocks: List["Block"] = Relationship(back_populates="project")
    # Requirement: End date later than start date

    @model_validator(mode='after')
    def check_dates(self):
        start = self.project_start_date
        end = self.project_end_date
        if start and end and end <= start:
            raise ValueError("project_end_date must be later than project_start_date")
        return self

class ProjectTeamMember(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "project_team_member"

    __table_args__ = (
        ForeignKeyConstraint(["tenant_id", "user_id"], ["user.tenant_id", "user.user_id"]),
    )

    team_member_id: uuid.UUID = Field(default_factory=uuid.uuid4, primary_key=True)
    tenant_id: str = Field(sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=False))
    project_id: uuid.UUID = Field(foreign_key="project.project_id")
    user_id: str = Field(max_length=255, sa_column=Column(String(255), nullable=False))
    role: str = Field(max_length=100)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )




class ProjectContext(SQLModel, table=True):
    """Store project contexts with attachments as JSONB."""
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "project_context"

    context_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: uuid.UUID = Field(
        sa_column=Column(ForeignKey("project.project_id", ondelete="CASCADE"), nullable=False)
    )
    context_title: str = Field(nullable=False)
    context_description: Optional[str] = Field(default=None)
    status: Optional[str] = Field(default=None)
    ingestion_id: Optional[str] = Field(default=None, index=True)
    # Chat history context tracking fields
    chat_session_id: Optional[uuid.UUID] = Field(default=None)
    boundary_message_id: Optional[str] = Field(default=None)
    attachments: list[dict] = Field(sa_column=Column(JSONB), default_factory=list)
    presigned_urls: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb")),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    
    project: Optional["Project"] = Relationship(back_populates="contexts")



class WorklistTask(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "worklist_task"

    __table_args__ = (
        CheckConstraint(
            "task_type IN ('Review', 'Approve', 'Provide Input')",
            name="ck_worklist_task_type",
        ),
        CheckConstraint(
            "status IN ('pending', 'in_progress', 'completed')",
            name="ck_worklist_status",
        ),
        Index(
            "ix_worklist_scope_status_assigned",
            "tenant_id",
            "assignee_user_id",
            "status",
            "assigned_at",
        ),
        Index(
            "ix_worklist_project_filter",
            "tenant_id",
            "project_id",
            "status",
            "assigned_at",
        ),
        Index(
            "ix_worklist_task_type_filter",
            "tenant_id",
            "task_type",
            "status",
            "assigned_at",
        ),
        Index(
            "ix_worklist_client_name",
            "tenant_id",
            "client_name",
        ),
        ForeignKeyConstraint(["tenant_id", "assignee_user_id"], ["user.tenant_id", "user.user_id"]),
    )

    task_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    tenant_id: str = Field(
        sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=False, index=True)
    )
    assignee_user_id: str = Field(
        sa_column=Column(String(255), nullable=False, index=True)
    )
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id", ondelete="SET NULL"), nullable=True),
    )
    journey_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("journey.journey_id", ondelete="SET NULL"), nullable=True),
    )
    step_id: Optional[str] = Field(default=None, max_length=255)
    chat_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("chat_session.chat_id", ondelete="SET NULL"), nullable=True),
    )
    phase_id: Optional[str] = Field(default=None, max_length=255)
    phase_name: Optional[str] = Field(default=None, max_length=255)

    project_name: Optional[str] = Field(default=None, max_length=255)
    client_name: Optional[str] = Field(default=None, max_length=255)
    step_name: Optional[str] = Field(default=None, max_length=255)
    message: Optional[str] = Field(default=None, max_length=2000)

    task_type: str = Field(max_length=32, nullable=False)
    status: str = Field(default="pending", max_length=32, nullable=False)

    due_date: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )
    assigned_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )
    completed_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )

    # 'step' (default) = a regular journey-step task
    # 'template_approval' = a public-template approval request
    task_category: str = Field(
        default="step",
        max_length=50,
        sa_column=Column(String(50), nullable=False, server_default=text("'step'")),
    )
    template_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("journey_template.template_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )

    is_valid: bool = Field(
        default=True,
        sa_column=Column(Boolean, nullable=False, server_default=text("true")),
    )
    is_deleted: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )
    deleted_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )

    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )

class Favorite(SQLModel, table=True):
    """Generic favorites table – supports projects, chat sessions, agents, and tools.

    Rules:
    - entity_type = 'project'      → project_id  is set, others NULL
    - entity_type = 'chat_session' → chat_session_id is set, others NULL
    - entity_type = 'agent'        → agent_id is set, others NULL
    - entity_type = 'tool'         → tool_id is set, others NULL

    Uniqueness is enforced via partial unique indexes so that NULL values
    (in the unused FK columns) don't break PostgreSQL's NULL != NULL semantics.
    """

    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "favorite"

    __table_args__ = (
        CheckConstraint(
            """
            (entity_type = 'project' AND project_id IS NOT NULL AND chat_session_id IS NULL AND agent_id IS NULL AND tool_id IS NULL)
            OR
            (entity_type = 'chat_session' AND chat_session_id IS NOT NULL AND project_id IS NULL AND agent_id IS NULL AND tool_id IS NULL)
            OR
            (entity_type = 'agent' AND agent_id IS NOT NULL AND project_id IS NULL AND chat_session_id IS NULL AND tool_id IS NULL)
            OR
            (entity_type = 'tool' AND tool_id IS NOT NULL AND project_id IS NULL AND chat_session_id IS NULL AND agent_id IS NULL)
            """,
            name="ck_favorite_entity_reference",
        ),
        # Partial unique index: one project favorite per (tenant, user, project)
        Index(
            "uq_favorite_project",
            "tenant_id",
            "user_id",
            "project_id",
            unique=True,
            postgresql_where=text("entity_type = 'project' AND project_id IS NOT NULL"),
        ),
        # Partial unique index: one chat-session favorite per (tenant, user, session)
        Index(
            "uq_favorite_chat_session",
            "tenant_id",
            "user_id",
            "chat_session_id",
            unique=True,
            postgresql_where=text("entity_type = 'chat_session' AND chat_session_id IS NOT NULL"),
        ),
        # Partial unique index: one agent favorite per (tenant, user, agent)
        Index(
            "uq_favorite_agent",
            "tenant_id",
            "user_id",
            "agent_id",
            unique=True,
            postgresql_where=text("entity_type = 'agent' AND agent_id IS NOT NULL"),
        ),
        # Partial unique index: one tool favorite per (tenant, user, tool)
        Index(
            "uq_favorite_tool",
            "tenant_id",
            "user_id",
            "tool_id",
            unique=True,
            postgresql_where=text("entity_type = 'tool' AND tool_id IS NOT NULL"),
        ),
        ForeignKeyConstraint(["tenant_id", "user_id"], ["user.tenant_id", "user.user_id"]),
    )

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    tenant_id: str = Field(
        sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=False)
    )
    user_id: str = Field(
        sa_column=Column(String(255), nullable=False)
    )
    # Discriminator: 'project' | 'chat_session' | 'agent' | 'tool'
    entity_type: str = Field(
        sa_column=Column(String(20), nullable=False)
    )
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("project.project_id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    chat_session_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("chat_session.chat_id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    agent_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), nullable=True),
    )
    tool_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), nullable=True),
    )
    favorite_created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), server_default=text("now()")),
    )
    entity_created_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )
    entity_updated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )





class ProjectVersion(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "project_version"

    version_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: uuid.UUID = Field(foreign_key="project.project_id")
    version_number: int
    blocks_snapshot: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    change_summary: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    author_id: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    project: Optional["Project"] = Relationship(back_populates="versions")


class Block(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "block"

    block_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: uuid.UUID = Field(foreign_key="project.project_id")
    type: Optional[str] = Field(default=None, max_length=100)
    content: Optional[dict] = Field(default=None, sa_column=Column(JSONB))
    position: Optional[int] = None
    author_id: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    project: Optional["Project"] = Relationship(back_populates="blocks")



# --------------------
# Journeys
# --------------------

class Journey(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey"

    __table_args__ = (
        CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED', 'APPROVED', "
            "'execution_started', 'execution_paused', 'execution_completed', 'execution_failed')",
            name="journey_status_check"
        ),
    )

    journey_id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True
    )
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("project.project_id", ondelete="SET NULL")
        )
    )
    tenant_id: Optional[str] = Field(
        default=None,
        sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=True),
    )
    type: str = Field(
        default="journey",
        sa_column=Column(String(20), nullable=False, server_default=text("'journey'")),
    )
    no_execute: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )
    source_type: Optional[str] = Field(
        default=None,
        max_length=20,
        sa_column=Column(String(20), nullable=True),
    )
    repo_config: Optional[dict] = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
    )
    external_ref: Optional[dict] = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
    )
    status: str = Field(nullable=False)
    summary: Optional[str] = Field(
        default=None,
        sa_column=Column(Text, nullable=True)
    )
    summary_updated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True)
    )
    execution_started_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True)
    )
    execution_ended_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True)
    )
    execution_source: Optional[str] = Field(
        default=None,
        sa_column=Column(String(50), nullable=True),
    )
    active_version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("journey_version.journey_version_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    active_version_label: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    shared_by: Optional[str] = Field(default=None, max_length=255)
    shared_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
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

    tenant: Optional["Tenant"] = Relationship(back_populates="journeys")
    drafts: List["JourneyDraft"] = Relationship(back_populates="journey")
    versions: List["JourneyVersion"] = Relationship(
        back_populates="journey",
        sa_relationship_kwargs={
            "foreign_keys": "[JourneyVersion.journey_id]",
            "primaryjoin": "Journey.journey_id == JourneyVersion.journey_id",
        },
    )
    chat_sessions: List["JourneyChatSession"] = Relationship(back_populates="journey")
    visualizations: List["Visualization"] = Relationship()


class JourneyChatSession(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_chat_session"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: uuid.UUID = Field(foreign_key="journey.journey_id")
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id"), nullable=True)
    )
    tenant_id: Optional[str] = Field(
        default=None,
        sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=True),
    )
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
    chat_session: Optional["ChatSession"] = Relationship(back_populates="journey_link")


class JourneyDraft(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_draft"

    draft_id: uuid.UUID = Field(
        default_factory=uuid.uuid4,
        primary_key=True
    )
    journey_id: uuid.UUID = Field(foreign_key="journey.journey_id")
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id", ondelete="SET NULL"))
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
    execution_payload: dict = Field(
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb")
        )
    ) 
    ih_workflow_id: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True, index=True),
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
    draft_number: Optional[int] = Field(
        default=None,
        sa_column=Column(Integer, nullable=True),
    )
    is_latest: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )
    created_by: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    created_at: Optional[datetime] = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True, server_default=text("now()")),
    )
    version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("journey_version.journey_version_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    is_draft: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )
    version_tag: Optional[str] = Field(
        default=None,
        sa_column=Column(String(64), nullable=True),
    )

    journey: Optional["Journey"] = Relationship(back_populates="drafts")


class JourneyVersion(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_version"

    __table_args__ = (
        ForeignKeyConstraint(["tenant_id", "created_by"], ["user.tenant_id", "user.user_id"]),
    )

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
    draft_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("journey_draft.draft_id", ondelete="RESTRICT"),
            nullable=True
        )
    )    
    version_seq: int = Field(nullable=False)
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
    tenant_id: Optional[str] = Field(default=None, sa_column=Column(ForeignKey("tenant.tenant_id"), nullable=True))
    created_by: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True)
    )
    created_at: datetime = Field(
        sa_column=Column(
            TIMESTAMP,
            server_default=text("now()")
        )
    )
    label: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    execution_payload: dict = Field(
        sa_column=Column(
            JSONB,
            nullable=False,
            server_default=text("'{}'::jsonb"),
        )
    )
    anchor_msg_seq: Optional[int] = Field(
        default=None,
        sa_column=Column(Integer, nullable=True),
    )
    anchor_message_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("conversation_history.message_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    journey: Optional["Journey"] = Relationship(
        back_populates="versions",
        sa_relationship_kwargs={
            "foreign_keys": "[JourneyVersion.journey_id]",
        },
    )


class JourneyVersionBranch(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_version_branch"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: uuid.UUID = Field(
        sa_column=Column(ForeignKey("journey.journey_id", ondelete="CASCADE"), nullable=False)
    )
    chat_id: uuid.UUID = Field(
        sa_column=Column(ForeignKey("chat_session.chat_id"), nullable=False)
    )
    source_version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("journey_version.journey_version_id"), nullable=True),
    )
    source_version_seq: Optional[int] = Field(
        default=None,
        sa_column=Column(Integer, nullable=True),
    )
    source_version_label: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    destination_version_id: uuid.UUID = Field(
        sa_column=Column(ForeignKey("journey_version.journey_version_id"), nullable=False)
    )
    destination_version_seq: int = Field(
        sa_column=Column(Integer, nullable=False)
    )
    destination_version_label: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    created_at: datetime = Field(
        sa_column=Column(TIMESTAMP(timezone=True), server_default=text("now()"))
    )


class JourneyStepExecution(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_step_execution"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: uuid.UUID = Field(
        sa_column=Column(ForeignKey("journey.journey_id", ondelete="CASCADE"), nullable=False)
    )
    step_id: uuid.UUID = Field(
        sa_column=Column(PG_UUID(as_uuid=True), nullable=False)
    )
    status: str = Field(max_length=50, nullable=False)
    execution_started_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )
    execution_ended_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )
    step_metadata: Optional[dict] = Field(
        default=None,
        sa_column=Column("metadata", JSONB, nullable=True),
    )


# --------------------
# Chat & Conversation
# --------------------

class ChatSession(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "chat_session"

    chat_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)

    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id", ondelete="SET NULL"))
    )

    tenant_id: str = Field(foreign_key="tenant.tenant_id")
    user_id: str = Field(max_length=255)
    title: Optional[str] = Field(default="", max_length=255)
    status: str = Field(max_length=50)
    created_from: Optional[str] = Field(default=None, max_length=50)
    memory_id: Optional[uuid.UUID] = Field(default=None)
    type: Optional[str] = Field(
        default="standard-chat",
        max_length=50,
        sa_column=Column(String(50), nullable=True, server_default=text("'standard-chat'"))
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    last_activity_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    is_deleted: bool = Field(default=False, sa_column=Column(Boolean, nullable=False, server_default=text("false")))
    deleted_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    tenant: Optional["Tenant"] = Relationship(back_populates="chat_sessions")
    messages: List["ConversationHistory"] = Relationship(back_populates="chat")
    journey_link: Optional["JourneyChatSession"] = Relationship(back_populates="chat_session")
    ingestions: List["ChatIngestion"] = Relationship(back_populates="chat")


class ChatIngestion(SQLModel, table=True):
    """Tracks Enterprise Memory ingestion_ids associated with a chat session.

    Each artifact upload request to a chat results in a single EM ingestion
    (one ingestion_id covers all files in that batch). A chat may accumulate
    many ingestion rows over time as users upload files incrementally.
    """

    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "chat_ingestion"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    chat_id: uuid.UUID = Field(
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("chat_session.chat_id", ondelete="CASCADE"),
            nullable=False,
        )
    )
    tenant_id: str = Field(foreign_key="tenant.tenant_id", max_length=255)
    ingestion_id: str = Field(max_length=255)
    filenames: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb")),
    )
    minio_document_path: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb")),
    )
    presigned_urls: list[str] = Field(
        default_factory=list,
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb")),
    )
    minio_bucket_name: Optional[str] = Field(default=None, max_length=255)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )

    chat: Optional["ChatSession"] = Relationship(back_populates="ingestions")


class ConversationHistory(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "conversation_history"

    message_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    chat_id: uuid.UUID = Field(foreign_key="chat_session.chat_id")
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id", ondelete="SET NULL"))
    )
    tenant_id: str = Field(foreign_key="tenant.tenant_id")
    user_id: str = Field(max_length=255)
    role: str = Field(max_length=50)
    content: str
    raw_content: Optional[str] = Field(default=None)
    type: str = Field(default="chat_message", max_length=50)
    mode: Optional[str] = Field(default=None, max_length=50)

    source: Optional[str] = Field(default=None, max_length=50)

    system_event: Optional[dict] = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True)
    )

    model_used: Optional[str] = Field(default=None, max_length=100)
    token_count: Optional[int] = Field(default=None)
    minio_bucket_name: Optional[str] = Field(default=None, max_length=255)
    document_path: Optional[str] = Field(default=None, max_length=1024)
    mcp_ui: Optional[str] = Field(
        default=None,
        sa_column=Column(Text, nullable=True),
    )
    chain_of_thought: list[dict] = Field(
        sa_column=Column(JSONB, nullable=True),
        default_factory=list,
    )
    time_taken_ms: Optional[int] = Field(default=None)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    is_deleted: bool = Field(default=False, sa_column=Column(Boolean, nullable=False, server_default=text("false")))
    deleted_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    msg_seq: Optional[int] = Field(
        default=None,
        sa_column=Column(Integer, nullable=True),
    )
    version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            ForeignKey("journey_version.journey_version_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    is_draft: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )
    version_tag: Optional[str] = Field(
        default=None,
        sa_column=Column(String(64), nullable=True),
    )

    chat: Optional["ChatSession"] = Relationship(back_populates="messages")
    visualizations: List["Visualization"] = Relationship(back_populates="message")

# --------------------
# Visualization
# --------------------

class Visualization(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "visualization"

    visualization_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    message_id: Optional[uuid.UUID] = Field(foreign_key="conversation_history.message_id")
    journey_id: Optional[uuid.UUID] = Field(foreign_key="journey.journey_id", default=None)
    step_id: Optional[uuid.UUID] = Field(default=None)
    doc_id: Optional[str] = Field(default=None, max_length=255)
    visualization_type: str = Field(max_length=50)
    version: int = Field(
        default=0,
        sa_column=Column(Integer, nullable=False, server_default=text("0")),
    )
    edited_by: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), nullable=True),
    )
    data: dict = Field(sa_column=Column(JSONB, nullable=False))
    raw_output: dict = Field(sa_column=Column(JSONB, nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )

    message: Optional["ConversationHistory"] = Relationship(back_populates="visualizations")

# --------------------
# Audit
# --------------------

class AuditEvent(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "audit_events"

    __table_args__ = (
        Index("idx_audit_events_tenant_time", "tenant_id", "occurred_at"),
        Index("idx_audit_events_resource", "resource_type", "resource_id", "occurred_at"),
        Index("idx_audit_events_event_type", "event_type", "occurred_at"),
        Index("idx_audit_events_project", "tenant_id", "project_id", "occurred_at"),
        Index("idx_audit_events_journey", "tenant_id", "journey_id", "occurred_at"),
        Index("idx_audit_events_step", "tenant_id", "step_id", "occurred_at"),
    )

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    event_type: str = Field(max_length=100, nullable=False)
    event_version: str = Field(default="1.0", max_length=10, nullable=False)
    tenant_id: str = Field(nullable=False, max_length=255)
    user_id: Optional[str] = Field(default=None, max_length=255)
    resource_type: str = Field(max_length=50, nullable=False)
    resource_id: str = Field(max_length=255, nullable=False)

    project_id: Optional[uuid.UUID] = Field(default=None)
    journey_id: Optional[uuid.UUID] = Field(default=None)
    step_id: Optional[uuid.UUID] = Field(default=None)

    event_data: dict = Field(
        default_factory=dict,
        sa_column=Column(JSONB, nullable=False, server_default=text("'{}'::jsonb")),
    )
    occurred_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )
    recorded_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )
    classification: str = Field(default="RESTRICTED", max_length=50, nullable=False)
    trace_id: Optional[str] = Field(default=None, max_length=64)
    request_id: Optional[str] = Field(default=None, max_length=64)


# --------------------
# Ops
# --------------------

class LLMAction(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "llm_action"

    action_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id", ondelete="SET NULL"))
    )
    tenant_id: str = Field(foreign_key="tenant.tenant_id")
    user_id: str = Field(max_length=255)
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

    tenant: Optional["Tenant"] = Relationship(back_populates="actions")
 
 
class EarlyAccessRequest(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "early_access_request"

    request_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    email: str = Field(max_length=255, nullable=False)
    business_and_regions: Optional[str] = Field(default=None, max_length=1000, nullable=False)
    markets_and_industry_details: Optional[str] = Field(default=None, max_length=1000, nullable=False)
    location: Optional[str] = Field(default=None, max_length=255, nullable=False)
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )

class JourneyCollaborator(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_collaborator"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    journey_id: uuid.UUID = Field(
        sa_column=Column(ForeignKey("journey.journey_id", ondelete="CASCADE"), nullable=False)
    )
    user_id: str = Field(max_length=255, sa_column=Column(String(255), nullable=False))
    step_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), nullable=True),
    )
    project_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(ForeignKey("project.project_id", ondelete="SET NULL"), nullable=True),
    )
    collab_role: str = Field(
        default="viewer",
        max_length=50,
        sa_column=Column(String(50), nullable=False, server_default=text("'viewer'")),
    )
    collab_status: str = Field(
        default="pending",
        max_length=50,
        sa_column=Column(String(50), nullable=False, server_default=text("'pending'")),
    )
    invited_by: Optional[str] = Field(
        default=None,
        max_length=255,
        sa_column=Column(String(255), nullable=True),
    )
    invited_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False, server_default=text("now()")),
    )

    journey: Optional["Journey"] = Relationship()
    project: Optional["Project"] = Relationship()


class JourneyTemplate(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_template"

    template_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    template_name: str = Field(
        sa_column=Column(Text, nullable=False, server_default=text("''::text"))
    )
    template_description: str = Field(
        sa_column=Column(Text, nullable=False, server_default=text("''::text"))
    )
    mode: str = Field(
        default="ask",
        sa_column=Column(String(20), nullable=False, server_default=text("'ask'")),
    )
    flow_json: dict = Field(
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb")
        )
    ) 
    execution_payload: dict = Field(
        sa_column=Column(
            JSONB,
            nullable=True,
            server_default=text("'{}'::jsonb")
        )
    )
    # role = seller_persona
    role: list[str] = Field(sa_column=Column(JSONB), default_factory=list)
    buyer_persona: list[dict[str, Any]] = Field(sa_column=Column(JSONB), default_factory=list)
    industry: list[str] = Field(sa_column=Column(JSONB), default_factory=list)
    tags: list[str] = Field(sa_column=Column(JSONB), default_factory=list)
    ticket_type: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    tower: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    sub_type: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    tech_cluster: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    compliance: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    environment: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    support_tier: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    criticality: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    geography: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    autonomy_gate: Optional[list[str]] = Field(default=None, sa_column=Column(JSONB, nullable=True, server_default=text("'[]'::jsonb")))
    template_type: str = Field(
        default="journey",
        sa_column=Column(String(20), nullable=True, server_default=text("'journey'")),
    )
    visibility: str = Field(
        default="private",
        sa_column=Column(String(20), nullable=False, server_default=text("'private'")),
    )
    status: Optional[str] = Field(
        default=None,
        sa_column=Column(String(50), nullable=True),
    )
    version: int = Field(
        default=1,
        sa_column=Column(Integer, nullable=False, server_default=text("1")),
    )
    creator_id: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    creator_name: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True))
    )
    source_journey_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), nullable=True),
    )
    # Immutable source-version provenance for journey templates.  This is
    # deliberately separate from the template backing journey's own version
    # pointers (approved_journey_version_id/pending_journey_version_id).
    source_journey_version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("journey_version.journey_version_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    is_archived: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default=text("false")),
    )
    approver_id: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    approver_name: Optional[str] = Field(
        default=None,
        sa_column=Column(String(255), nullable=True),
    )
    approver_comments: Optional[str] = Field(
        default=None,
        sa_column=Column(Text, nullable=True),
    )
    creator_comments: Optional[str] = Field(
        default=None,
        sa_column=Column(Text, nullable=True),
    )
    new_journey_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), nullable=True),
    )
    approved_journey_version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("journey_version.journey_version_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    pending_journey_version_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(
            PG_UUID(as_uuid=True),
            ForeignKey("journey_version.journey_version_id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    em_template_id: Optional[str] = Field(
        default=None,
        sa_column=Column(Text, nullable=True),
    )
    em_version_no: Optional[int] = Field(
        default=None,
        sa_column=Column(Integer, nullable=True),
    )


class JourneyTemplateMetadata(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "journey_template_metadata"

    id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    tag: str = Field(sa_column=Column(String(255), nullable=False, unique=True))
    values: list = Field(
        sa_column=Column(JSONB, nullable=False, server_default=text("'[]'::jsonb"))
    )


class StaticPromptTemplate(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "static_prompt_template"

    __table_args__ = (
        UniqueConstraint("prompt_key", "language", name="uq_static_prompt_key_language"),
    )

    prompt_template_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)
    prompt_key: str = Field(sa_column=Column(Text, nullable=False))
    template_title: str = Field(sa_column=Column(Text, nullable=False))
    template_description: Optional[str] = Field(
        default=None, sa_column=Column(Text, nullable=True)
    )
    template_prompt: str = Field(sa_column=Column(Text, nullable=False))
    mode: str = Field(
        default="ask",
        sa_column=Column(String(20), nullable=False, server_default=text("'ask'")),
    )
    role: list[str] = Field(sa_column=Column(JSONB, nullable=False), default_factory=list)
    buyer_persona: list[dict[str, Any]] = Field(
        sa_column=Column(JSONB, nullable=False), default_factory=list
    )
    industry: list[str] = Field(sa_column=Column(JSONB, nullable=False), default_factory=list)
    language: str = Field(sa_column=Column(String(16), nullable=False))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )
    updated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )


# --------------------
# Agent
# --------------------

class Agent(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "agent"

    __table_args__ = (
        CheckConstraint(
            "status IN ('CREATING', 'PREPARING', 'PREPARED', 'NOT_PREPARED', 'FAILED', 'UPDATING', 'DELETING', 'PUBLISHED')",
            name="agent_status_check"
        ),
    )

    agent_id: uuid.UUID = Field(default_factory=generate_uuid, primary_key=True)

    tenant_id: str = Field(
        sa_column=Column(String(255), nullable=False)
    )
    user_id: str = Field(
        sa_column=Column(String(255), nullable=False)
    )

    # Identity
    name: str = Field(sa_column=Column(String(255), nullable=False))
    icon: Optional[str] = Field(default=None, sa_column=Column(String(100), nullable=True))
    description: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))

    # Extended metadata
    domain: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    environment: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    business_goal: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    target_audience: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    agent_pattern: Optional[str] = Field(default=None, sa_column=Column(String(200), nullable=True))
    agent_users: Optional[list] = Field(default=None, sa_column=Column(JSONB, nullable=True))
    success_metrics: Optional[list] = Field(default=None, sa_column=Column(JSONB, nullable=True))

    # Instructions
    instructions: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    instruction_template: Optional[str] = Field(
        default=None,
        sa_column=Column(String(100), nullable=True),
    )

    # Prompt configuration
    tone: Optional[str] = Field(default=None, sa_column=Column(String(100), nullable=True))
    style: Optional[str] = Field(default=None, sa_column=Column(String(100), nullable=True))
    effective_instructions: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    prompt_health: Optional[dict] = Field(default=None, sa_column=Column(JSONB, nullable=True))

    # Protocol (e.g. "sdk", "langgraph")
    protocol: Optional[str] = Field(default=None, sa_column=Column(String(100), nullable=True))

    # Intelligence
    model: Optional[str] = Field(default=None, sa_column=Column(String(100), nullable=True))

    # Knowledge & Tools
    knowledge_files: Optional[list] = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
    )
    tools: Optional[list] = Field(
        default=None,
        sa_column=Column(JSONB, nullable=True),
    )

    # EM Collection
    collection_id: Optional[str] = Field(default=None, sa_column=Column(String(255), nullable=True))
    collection_status: Optional[str] = Field(default=None, sa_column=Column(String(50), nullable=True))

    # External build reference
    build_id: Optional[str] = Field(default=None, sa_column=Column(String(255), nullable=True))

    # Catalog & ROI metadata supplied by the user at creation time
    catalog_config: Optional[dict] = Field(default=None, sa_column=Column(JSONB, nullable=True))
    source_config: Optional[dict] = Field(default=None, sa_column=Column(JSONB, nullable=True))

    # Build pipeline output
    runtime_config: Optional[dict] = Field(default=None, sa_column=Column(JSONB, nullable=True))
    deploy_url: Optional[str] = Field(default=None, sa_column=Column(String(500), nullable=True))
    test_result: Optional[dict] = Field(default=None, sa_column=Column(JSONB, nullable=True))
    build_error: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))

    # Lifecycle
    status: str = Field(
        default="NOT_PREPARED",
        sa_column=Column(String(50), nullable=False, server_default="NOT_PREPARED"),
    )
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )
    updated_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )
    deleted_at: Optional[datetime] = Field(
        default=None,
        sa_column=Column(TIMESTAMP(timezone=True), nullable=True),
    )
    is_deleted: bool = Field(
        default=False,
        sa_column=Column(Boolean, nullable=False, server_default="false"),
    )


class AgentFile(SQLModel, table=True):
    @declared_attr.directive
    def __tablename__(cls) -> str:
        return "agent_files"

    file_id: Optional[str] = Field(default=None, sa_column=Column(String(255), primary_key=True))
    upload_id: Optional[str] = Field(default=None, sa_column=Column(String(255), nullable=True))
    collection_id: Optional[str] = Field(default=None, sa_column=Column(String(255), nullable=True))
    agent_id: Optional[uuid.UUID] = Field(
        default=None,
        sa_column=Column(PG_UUID(as_uuid=True), ForeignKey("agent.agent_id"), nullable=True),
    )
    status: Optional[str] = Field(default="Draft", sa_column=Column(String(50), nullable=True, server_default="Draft"))
    failure_reason: Optional[str] = Field(default=None, sa_column=Column(Text, nullable=True))
    file_name: Optional[str] = Field(default=None, sa_column=Column(String(500), nullable=True))
    file_size: Optional[int] = Field(default=None, sa_column=Column(Integer, nullable=True))
    content_type: Optional[str] = Field(default=None, sa_column=Column(String(255), nullable=True))
    created_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        sa_column=Column(TIMESTAMP(timezone=True), nullable=False),
    )
