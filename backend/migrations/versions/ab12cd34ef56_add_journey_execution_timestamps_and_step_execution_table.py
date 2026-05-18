"""add journey execution timestamps and journey_step_execution table

Revision ID: ab12cd34ef56
Revises: f8aba64586de
Create Date: 2026-05-18 00:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision: str = "ab12cd34ef56"
down_revision: Union[str, Sequence[str], None] = "f8aba64586de"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "journey",
        sa.Column("execution_started_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )
    op.add_column(
        "journey",
        sa.Column("execution_ended_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )

    op.create_table(
        "journey_step_execution",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("step_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(length=50), nullable=False),
        sa.Column("execution_started_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("execution_ended_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.Column("metadata", postgresql.JSONB(), nullable=True),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "status IN ('started', 'completed', 'failed')",
            name="journey_step_execution_status_check",
        ),
        sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("journey_id", "step_id", name="uq_journey_step_execution_journey_step"),
    )
    op.create_index("idx_journey_step_execution_journey", "journey_step_execution", ["journey_id"], unique=False)
    op.create_index(
        "idx_journey_step_execution_journey_step",
        "journey_step_execution",
        ["journey_id", "step_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("idx_journey_step_execution_journey_step", table_name="journey_step_execution")
    op.drop_index("idx_journey_step_execution_journey", table_name="journey_step_execution")
    op.drop_table("journey_step_execution")

    op.drop_column("journey", "execution_ended_at")
    op.drop_column("journey", "execution_started_at")
