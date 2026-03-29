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
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'conversation_history'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'conversation_history' AND column_name = 'mcp_ui'
            ) THEN
                ALTER TABLE conversation_history ADD COLUMN mcp_ui TEXT;
            END IF;
        END$$;
    """))


def downgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'conversation_history') THEN
                ALTER TABLE conversation_history DROP COLUMN IF EXISTS mcp_ui;
            END IF;
        END$$;
    """))
