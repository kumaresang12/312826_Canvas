"""add summary and summary_updated_at columns to journey

Revision ID: 3a7f1c2e8b94
Revises: 019f5b5cae53
Create Date: 2026-04-01 08:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "3a7f1c2e8b94"
down_revision: Union[str, Sequence[str], None] = "019f5b5cae53"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "journey",
        sa.Column("summary", sa.Text(), nullable=True),
    )
    op.add_column(
        "journey",
        sa.Column(
            "summary_updated_at",
            sa.TIMESTAMP(timezone=True),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("journey", "summary_updated_at")
    op.drop_column("journey", "summary")
