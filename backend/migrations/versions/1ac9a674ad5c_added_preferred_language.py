"""added preferred_language

Revision ID: 1ac9a674ad5c
Revises: fa1b2c3d4e5f
Create Date: 2026-07-24 00:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "1ac9a674ad5c"
down_revision: str | None = "fa1b2c3d4e5f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "conversation_history",
        sa.Column("preferred_language", sa.String(length=35), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("conversation_history", "preferred_language")
