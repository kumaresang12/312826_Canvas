"""Add mcp_ui to conversation_history for assistant MCP UI payload on chat_message rows

Revision ID: c7e4f1a2b8d0
Revises: b6d9a2e14c7f
Create Date: 2026-03-23

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c7e4f1a2b8d0"
down_revision: Union[str, Sequence[str], None] = "b6d9a2e14c7f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "conversation_history",
        sa.Column("mcp_ui", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("conversation_history", "mcp_ui")
