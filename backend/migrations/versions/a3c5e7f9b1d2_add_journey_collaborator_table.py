"""add journey_collaborator table

Revision ID: a3c5e7f9b1d2
Revises: f4a9b8c7d6e5
Create Date: 2026-05-05 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "a3c5e7f9b1d2"
down_revision: Union[str, Sequence[str], None] = "f4a9b8c7d6e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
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
