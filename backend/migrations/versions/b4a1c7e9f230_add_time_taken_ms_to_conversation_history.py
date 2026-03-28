"""Add time_taken_ms to conversation_history for tracking response generation time

Revision ID: b4a1c7e9f230
Revises: a3f7c9d2e1b5
Create Date: 2026-03-25

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b4a1c7e9f230"
down_revision: Union[str, Sequence[str], None] = "a3f7c9d2e1b5"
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
                WHERE table_name = 'conversation_history'
                  AND column_name = 'time_taken_ms'
            ) THEN
                ALTER TABLE conversation_history ADD COLUMN time_taken_ms INTEGER;
            END IF;
        END$$;
    """))


def downgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'conversation_history') THEN
                ALTER TABLE conversation_history DROP COLUMN IF EXISTS time_taken_ms;
            END IF;
        END$$;
    """))
