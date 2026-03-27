"""Add summary columns to journey

Revision ID: 9d2b6f4c1a7e
Revises: b4a1c7e9f230
Create Date: 2026-03-27

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "9d2b6f4c1a7e"
down_revision: Union[str, Sequence[str], None] = "b4a1c7e9f230"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "journey",
        sa.Column("summary", sa.Text(), nullable=True),
    )
    op.add_column(
        "journey",
        sa.Column("summary_updated_at", sa.TIMESTAMP(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("journey", "summary_updated_at")
    op.drop_column("journey", "summary")
