"""add type column to chat_session table

Revision ID: e3f5a7b2c1d6
Revises: d2f4a6c8e0b1
Create Date: 2026-05-04 10:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e3f5a7b2c1d6"
down_revision: Union[str, Sequence[str], None] = "d2f4a6c8e0b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "chat_session",
        sa.Column(
            "type",
            sa.String(length=50),
            nullable=True,
            server_default=sa.text("'standard-chat'"),
        ),
    )


def downgrade() -> None:
    op.drop_column("chat_session", "type")
