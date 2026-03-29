"""Add chain_of_thought JSONB column to conversation_history

Revision ID: 2625916557e4
Revises: d4b2e8f1a7c3
Create Date: 2026-03-27 13:29:13.360478

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


revision: str = "2625916557e4"
down_revision: Union[str, Sequence[str], None] = "d4b2e8f1a7c3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ---------------------------------------------------------------------------
# Idempotent helpers — use these instead of raw op.add_column / op.drop_column
# so migrations are safe to re-run and work regardless of whether init_db
# (create_all) has already created the schema.
# ---------------------------------------------------------------------------


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
    """)
    )


def _drop_column_if_exists(table: str, column: str) -> None:
    op.execute(sa.text(f"ALTER TABLE {table} DROP COLUMN IF EXISTS {column}"))


def upgrade() -> None:
    _add_column_if_not_exists(
        "conversation_history",
        "chain_of_thought",
        "JSONB DEFAULT '[]'::jsonb"
    )


def downgrade() -> None:
    _drop_column_if_exists("conversation_history", "chain_of_thought")
