"""consolidate single user edit schema changes

Revision ID: c6e8f0a2b4d6
Revises: 46a7c8aab4c9
Create Date: 2026-05-06 10:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "c6e8f0a2b4d6"
down_revision: Union[str, Sequence[str], None] = "46a7c8aab4c9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "visualization",
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.add_column(
        "visualization",
        sa.Column("edited_by", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "visualization",
        sa.Column("doc_id", sa.String(length=255), nullable=True),
    )

    op.execute(
        """
        UPDATE visualization
        SET doc_id = 'visualization:' || step_id::text
        WHERE step_id IS NOT NULL
          AND (doc_id IS NULL OR doc_id = '');
        """
    )

    op.create_index(
        "ix_visualization_doc_id",
        "visualization",
        ["doc_id"],
        unique=False,
    )

    op.add_column(
        "chat_session",
        sa.Column(
            "type",
            sa.String(length=50),
            nullable=True,
            server_default=sa.text("'standard-chat'"),
        ),
    )

    op.create_table(
        "collaboration_status",
        sa.Column("collab_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("chat_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("step_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(["chat_id"], ["chat_session.chat_id"]),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"]),
        sa.PrimaryKeyConstraint("collab_id"),
    )
    op.create_index("ix_collaboration_status_chat_id", "collaboration_status", ["chat_id"], unique=False)
    op.create_index("ix_collaboration_status_journey_id", "collaboration_status", ["journey_id"], unique=False)
    op.create_index("ix_collaboration_status_project_id", "collaboration_status", ["project_id"], unique=False)

    op.create_table(
        "journey_collaborator",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("step_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "collab_role",
            sa.String(length=50),
            nullable=False,
            server_default=sa.text("'viewer'"),
        ),
        sa.Column(
            "collab_status",
            sa.String(length=50),
            nullable=False,
            server_default=sa.text("'pending'"),
        ),
        sa.Column("invited_by", sa.String(length=255), nullable=True),
        sa.Column(
            "invited_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["journey_id"],
            ["journey.journey_id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["project.project_id"],
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "collab_role IN ('viewer', 'editor', 'reviewer', 'approver')",
            name="ck_journey_collaborator_role",
        ),
        sa.CheckConstraint(
            "collab_status IN ('pending', 'accepted', 'declined', 'revoked')",
            name="ck_journey_collaborator_status",
        ),
    )
    op.create_index(
        "ix_journey_collaborator_journey_user",
        "journey_collaborator",
        ["journey_id", "user_id"],
    )
    op.create_index(
        "ix_journey_collaborator_project",
        "journey_collaborator",
        ["project_id", "user_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_journey_collaborator_project", table_name="journey_collaborator")
    op.drop_index("ix_journey_collaborator_journey_user", table_name="journey_collaborator")
    op.drop_table("journey_collaborator")

    op.drop_index("ix_collaboration_status_project_id", table_name="collaboration_status")
    op.drop_index("ix_collaboration_status_journey_id", table_name="collaboration_status")
    op.drop_index("ix_collaboration_status_chat_id", table_name="collaboration_status")
    op.drop_table("collaboration_status")

    op.drop_column("chat_session", "type")

    op.drop_index("ix_visualization_doc_id", table_name="visualization")
    op.drop_column("visualization", "doc_id")
    op.drop_column("visualization", "edited_by")
    op.drop_column("visualization", "version")