"""initial schema

Revision ID: 001_initial_schema
Revises: 
Create Date: 2026-03-29 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "0001_initial_full_schema"
down_revision = "0001_initial_full_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Enable extension if needed
    op.execute('CREATE EXTENSION IF NOT EXISTS "pgcrypto";')

    # --------------------
    # tenant
    # --------------------
    op.create_table(
        "tenant",
        sa.Column("tenant_id", sa.String(length=255), primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("region", sa.String(), nullable=True),
    )

    # --------------------
    # user
    # --------------------
    op.create_table(
        "user",
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("tenant_id", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=True),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("preferred_username", sa.String(length=255), nullable=True),
        sa.Column("given_name", sa.String(length=255), nullable=True),
        sa.Column("family_name", sa.String(length=255), nullable=True),
        sa.Column("roles", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("region", sa.String(length=50), nullable=True),
        sa.Column("display_name", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.PrimaryKeyConstraint("user_id", "tenant_id"),
    )

    # --------------------
    # chat_session
    # --------------------
    op.create_table(
        "chat_session",
        sa.Column("chat_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=True),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column("memory_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("last_activity_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
    )

    # --------------------
    # project
    # --------------------
    op.create_table(
        "project",
        sa.Column("project_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=True),
        sa.Column("created_by", sa.String(length=255), nullable=True),
        sa.Column("chat_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("title", sa.String(length=100), nullable=False),
        sa.Column("status", sa.String(), nullable=False, server_default=sa.text("'Draft'")),
        sa.Column("project_type", sa.String(), nullable=True),
        sa.Column("client", sa.String(), nullable=True),
        sa.Column("industry", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("team_members", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("context", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("models", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("agent_selection_policy", sa.String(), nullable=True),
        sa.Column("attachments", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("description", sa.String(), nullable=True),
        sa.Column("project_start_date", sa.DateTime(), nullable=True),
        sa.Column("project_end_date", sa.DateTime(), nullable=True),
        sa.Column("em_project_id", sa.String(), nullable=False),
        sa.Column("ingestion_id", sa.String(), nullable=True),
        sa.Column("classification", sa.String(), nullable=True),
        sa.Column("current_version", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at", sa.TIMESTAMP(), nullable=True, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.ForeignKeyConstraint(["chat_session_id"], ["chat_session.chat_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id", "user_id"], ["user.tenant_id", "user.user_id"]),
        sa.ForeignKeyConstraint(["tenant_id", "created_by"], ["user.tenant_id", "user.user_id"]),
        sa.UniqueConstraint("tenant_id", "title", name="uq_project_title_per_tenant"),
    )
    op.create_index("ix_project_title", "project", ["title"], unique=False)
    op.create_index("ix_project_em_project_id", "project", ["em_project_id"], unique=False)
    op.create_index("ix_project_ingestion_id", "project", ["ingestion_id"], unique=False)

    # add FK from chat_session.project_id after project exists
    op.create_foreign_key(
        "fk_chat_session_project_id",
        "chat_session",
        "project",
        ["project_id"],
        ["project_id"],
        ondelete="SET NULL",
    )

    # --------------------
    # project_team_member
    # --------------------
    op.create_table(
        "project_team_member",
        sa.Column("team_member_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"]),
        sa.ForeignKeyConstraint(["tenant_id", "user_id"], ["user.tenant_id", "user.user_id"]),
    )

    # --------------------
    # project_context
    # --------------------
    op.create_table(
        "project_context",
        sa.Column("context_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("context_title", sa.String(), nullable=False),
        sa.Column("context_description", sa.String(), nullable=True),
        sa.Column("status", sa.String(), nullable=True),
        sa.Column("ingestion_id", sa.String(), nullable=True),
        sa.Column("attachments", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="CASCADE"),
    )
    op.create_index("ix_project_context_ingestion_id", "project_context", ["ingestion_id"], unique=False)

    # --------------------
    # project_version
    # --------------------
    op.create_table(
        "project_version",
        sa.Column("version_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("blocks_snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("change_summary", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("author_id", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"]),
    )

    # --------------------
    # block
    # --------------------
    op.create_table(
        "block",
        sa.Column("block_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("type", sa.String(length=100), nullable=True),
        sa.Column("content", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("position", sa.Integer(), nullable=True),
        sa.Column("author_id", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"]),
    )

    # --------------------
    # journey
    # --------------------
    op.create_table(
        "journey",
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tenant_id", sa.String(), nullable=True),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(), nullable=True, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.TIMESTAMP(), nullable=True),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED', 'execution_started', 'execution_completed', 'execution_failed')",
            name="journey_status_check",
        ),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
    )

    # --------------------
    # journey_draft
    # --------------------
    op.create_table(
        "journey_draft",
        sa.Column("draft_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("flow_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("flow_metadata", postgresql.JSONB(astext_type=sa.Text()), nullable=True, server_default=sa.text("'{}'::jsonb")),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("status", sa.String(), nullable=True, server_default=sa.text("'ACTIVE'")),
        sa.Column("is_auto_save", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("locked_by", sa.String(), nullable=True),
        sa.Column("lock_expires_at", sa.TIMESTAMP(), nullable=True),
        sa.Column("updated_at", sa.TIMESTAMP(), nullable=True, server_default=sa.text("now()")),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="SET NULL"),
    )

    # --------------------
    # journey_version
    # --------------------
    op.create_table(
        "journey_version",
        sa.Column("journey_version_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("snapshot_json", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("parent_version_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tenant_id", sa.String(), nullable=True),
        sa.Column("created_by", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(), nullable=True, server_default=sa.text("now()")),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["parent_version_id"], ["journey_version.journey_version_id"]),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.ForeignKeyConstraint(["tenant_id", "created_by"], ["user.tenant_id", "user.user_id"]),
    )

    # --------------------
    # conversation_history
    # --------------------
    op.create_table(
        "conversation_history",
        sa.Column("message_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("chat_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=50), nullable=False),
        sa.Column("content", sa.String(), nullable=False),
        sa.Column("raw_content", sa.String(), nullable=True),
        sa.Column("type", sa.String(length=50), nullable=False, server_default=sa.text("'chat_message'")),
        sa.Column("source", sa.String(length=50), nullable=True),
        sa.Column("system_event", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("model_used", sa.String(length=100), nullable=True),
        sa.Column("token_count", sa.Integer(), nullable=True),
        sa.Column("minio_bucket_name", sa.String(length=255), nullable=True),
        sa.Column("document_path", sa.String(length=1024), nullable=True),
        sa.Column("mcp_ui", sa.Text(), nullable=True),
        sa.Column("chain_of_thought", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("time_taken_ms", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["chat_id"], ["chat_session.chat_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
    )

    # --------------------
    # journey_chat_session
    # --------------------
    op.create_table(
        "journey_chat_session",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tenant_id", sa.String(), nullable=True),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("chat_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("last_activity_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"]),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.ForeignKeyConstraint(["chat_id"], ["chat_session.chat_id"]),
    )

    # --------------------
    # visualization
    # --------------------
    op.create_table(
        "visualization",
        sa.Column("visualization_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("step_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("visualization_type", sa.String(length=50), nullable=False),
        sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("raw_output", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["message_id"], ["conversation_history.message_id"]),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"]),
    )

    # --------------------
    # worklist_task
    # --------------------
    op.create_table(
        "worklist_task",
        sa.Column("task_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("assignee_user_id", sa.String(length=255), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("step_id", sa.String(length=255), nullable=True),
        sa.Column("chat_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("phase_id", sa.String(length=255), nullable=True),
        sa.Column("phase_name", sa.String(length=255), nullable=True),
        sa.Column("project_name", sa.String(length=255), nullable=True),
        sa.Column("client_name", sa.String(length=255), nullable=True),
        sa.Column("step_name", sa.String(length=255), nullable=True),
        sa.Column("message", sa.String(length=2000), nullable=True),
        sa.Column("task_type", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("due_date", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("assigned_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("completed_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("is_valid", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("deleted_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint("task_type IN ('Review', 'Approve', 'Provide Input')", name="ck_worklist_task_type"),
        sa.CheckConstraint("status IN ('pending', 'in_progress', 'completed')", name="ck_worklist_status"),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["chat_id"], ["chat_session.chat_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id", "assignee_user_id"], ["user.tenant_id", "user.user_id"]),
    )
    op.create_index("ix_worklist_task_tenant_id", "worklist_task", ["tenant_id"], unique=False)
    op.create_index("ix_worklist_task_assignee_user_id", "worklist_task", ["assignee_user_id"], unique=False)
    op.create_index("ix_worklist_scope_status_assigned", "worklist_task", ["tenant_id", "assignee_user_id", "status", "assigned_at"], unique=False)
    op.create_index("ix_worklist_project_filter", "worklist_task", ["tenant_id", "project_id", "status", "assigned_at"], unique=False)
    op.create_index("ix_worklist_task_type_filter", "worklist_task", ["tenant_id", "task_type", "status", "assigned_at"], unique=False)
    op.create_index("ix_worklist_client_name", "worklist_task", ["tenant_id", "client_name"], unique=False)

    # --------------------
    # favorite
    # --------------------
    op.create_table(
        "favorite",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("entity_type", sa.String(length=20), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("chat_session_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("agent_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tool_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("favorite_created_at", sa.TIMESTAMP(timezone=True), nullable=True, server_default=sa.text("now()")),
        sa.Column("entity_created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("entity_updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.CheckConstraint(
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
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["chat_session_id"], ["chat_session.chat_id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["tenant_id", "user_id"], ["user.tenant_id", "user.user_id"]),
    )
    op.create_index(
        "uq_favorite_project",
        "favorite",
        ["tenant_id", "user_id", "project_id"],
        unique=True,
        postgresql_where=sa.text("entity_type = 'project' AND project_id IS NOT NULL"),
    )
    op.create_index(
        "uq_favorite_chat_session",
        "favorite",
        ["tenant_id", "user_id", "chat_session_id"],
        unique=True,
        postgresql_where=sa.text("entity_type = 'chat_session' AND chat_session_id IS NOT NULL"),
    )
    op.create_index(
        "uq_favorite_agent",
        "favorite",
        ["tenant_id", "user_id", "agent_id"],
        unique=True,
        postgresql_where=sa.text("entity_type = 'agent' AND agent_id IS NOT NULL"),
    )
    op.create_index(
        "uq_favorite_tool",
        "favorite",
        ["tenant_id", "user_id", "tool_id"],
        unique=True,
        postgresql_where=sa.text("entity_type = 'tool' AND tool_id IS NOT NULL"),
    )

    # --------------------
    # audit_events
    # --------------------
    op.create_table(
        "audit_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("event_type", sa.String(length=100), nullable=False),
        sa.Column("event_version", sa.String(length=10), nullable=False, server_default=sa.text("'1.0'")),
        sa.Column("tenant_id", sa.String(length=255), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=True),
        sa.Column("resource_type", sa.String(length=50), nullable=False),
        sa.Column("resource_id", sa.String(length=255), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("step_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("event_data", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("occurred_at", sa.TIMESTAMP(timezone=True), nullable=False),
        sa.Column("recorded_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("classification", sa.String(length=50), nullable=False, server_default=sa.text("'RESTRICTED'")),
        sa.Column("trace_id", sa.String(length=64), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=True),
    )
    op.create_index("idx_audit_events_tenant_time", "audit_events", ["tenant_id", "occurred_at"], unique=False)
    op.create_index("idx_audit_events_resource", "audit_events", ["resource_type", "resource_id", "occurred_at"], unique=False)
    op.create_index("idx_audit_events_event_type", "audit_events", ["event_type", "occurred_at"], unique=False)
    op.create_index("idx_audit_events_project", "audit_events", ["tenant_id", "project_id", "occurred_at"], unique=False)
    op.create_index("idx_audit_events_journey", "audit_events", ["tenant_id", "journey_id", "occurred_at"], unique=False)
    op.create_index("idx_audit_events_step", "audit_events", ["tenant_id", "step_id", "occurred_at"], unique=False)

    # --------------------
    # llm_action
    # --------------------
    op.create_table(
        "llm_action",
        sa.Column("action_id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("tenant_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("action_type", sa.String(length=100), nullable=True),
        sa.Column("status", sa.String(length=50), nullable=True),
        sa.Column("diff_preview", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("raw_output", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("token_count", sa.Integer(), nullable=True),
        sa.Column("model_used", sa.String(length=100), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("applied_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
    )


def downgrade() -> None:
    op.drop_table("llm_action")

    op.drop_index("idx_audit_events_step", table_name="audit_events")
    op.drop_index("idx_audit_events_journey", table_name="audit_events")
    op.drop_index("idx_audit_events_project", table_name="audit_events")
    op.drop_index("idx_audit_events_event_type", table_name="audit_events")
    op.drop_index("idx_audit_events_resource", table_name="audit_events")
    op.drop_index("idx_audit_events_tenant_time", table_name="audit_events")
    op.drop_table("audit_events")

    op.drop_index("uq_favorite_tool", table_name="favorite")
    op.drop_index("uq_favorite_agent", table_name="favorite")
    op.drop_index("uq_favorite_chat_session", table_name="favorite")
    op.drop_index("uq_favorite_project", table_name="favorite")
    op.drop_table("favorite")

    op.drop_index("ix_worklist_client_name", table_name="worklist_task")
    op.drop_index("ix_worklist_task_type_filter", table_name="worklist_task")
    op.drop_index("ix_worklist_project_filter", table_name="worklist_task")
    op.drop_index("ix_worklist_scope_status_assigned", table_name="worklist_task")
    op.drop_index("ix_worklist_task_assignee_user_id", table_name="worklist_task")
    op.drop_index("ix_worklist_task_tenant_id", table_name="worklist_task")
    op.drop_table("worklist_task")

    op.drop_table("visualization")
    op.drop_table("journey_chat_session")
    op.drop_table("conversation_history")
    op.drop_table("journey_version")
    op.drop_table("journey_draft")
    op.drop_table("journey")
    op.drop_table("block")
    op.drop_table("project_version")

    op.drop_index("ix_project_context_ingestion_id", table_name="project_context")
    op.drop_table("project_context")

    op.drop_table("project_team_member")

    op.drop_index("ix_project_ingestion_id", table_name="project")
    op.drop_index("ix_project_em_project_id", table_name="project")
    op.drop_index("ix_project_title", table_name="project")
    op.drop_table("project")

    op.drop_constraint("fk_chat_session_project_id", "chat_session", type_="foreignkey")
    op.drop_table("chat_session")

    op.drop_table("user")
    op.drop_table("tenant")