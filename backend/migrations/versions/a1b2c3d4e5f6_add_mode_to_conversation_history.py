"""add mode column to conversation_history

Revision ID: a1b2c3d4e5f6
Revises: ec7fd1454801
Create Date: 2026-04-13 00:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "ec7fd1454801"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "conversation_history",
        sa.Column("mode", sa.String(50), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("conversation_history", "mode")
