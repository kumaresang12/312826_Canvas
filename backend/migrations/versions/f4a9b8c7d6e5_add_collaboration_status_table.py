"""add collaboration_status table

Revision ID: f4a9b8c7d6e5
Revises: e3f5a7b2c1d6
Create Date: 2026-05-04 16:20:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "f4a9b8c7d6e5"
down_revision: Union[str, Sequence[str], None] = "e3f5a7b2c1d6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "collaboration_status",
        sa.Column("collab_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.String(length=255), nullable=False),
        sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("chat_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("step_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.ForeignKeyConstraint(["chat_id"], ["chat_session.chat_id"]),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"]),
        sa.ForeignKeyConstraint(["project_id"], ["project.project_id"]),
        sa.PrimaryKeyConstraint("collab_id"),
    )
    op.create_index("ix_collaboration_status_chat_id", "collaboration_status", ["chat_id"], unique=False)
    op.create_index("ix_collaboration_status_journey_id", "collaboration_status", ["journey_id"], unique=False)
    op.create_index("ix_collaboration_status_project_id", "collaboration_status", ["project_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_collaboration_status_project_id", table_name="collaboration_status")
    op.drop_index("ix_collaboration_status_journey_id", table_name="collaboration_status")
    op.drop_index("ix_collaboration_status_chat_id", table_name="collaboration_status")
    op.drop_table("collaboration_status")
