"""add version and edited_by columns to visualization

Revision ID: d2f4a6c8e0b1
Revises: 9f3e2d1c4b6a
Create Date: 2026-04-28 14:10:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d2f4a6c8e0b1"
down_revision: Union[str, Sequence[str], None] = "9f3e2d1c4b6a"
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


def downgrade() -> None:
    op.drop_column("visualization", "edited_by")
    op.drop_column("visualization", "version")
