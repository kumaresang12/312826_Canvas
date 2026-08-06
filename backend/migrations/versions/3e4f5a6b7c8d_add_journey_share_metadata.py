"""add journey share metadata

Revision ID: 3e4f5a6b7c8d
Revises: 1c2d3e4f5a6b
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "3e4f5a6b7c8d"
down_revision: Union[str, Sequence[str], None] = "1c2d3e4f5a6b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "ALTER TABLE journey ADD COLUMN IF NOT EXISTS shared_by VARCHAR(255)"
        )
    )
    op.execute(
        sa.text("ALTER TABLE journey ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ")
    )


def downgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey DROP COLUMN IF EXISTS shared_at"))
    op.execute(sa.text("ALTER TABLE journey DROP COLUMN IF EXISTS shared_by"))
