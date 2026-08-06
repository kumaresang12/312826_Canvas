"""add created_from column to chat_session

Revision ID: c9d8e7f6a5b4
Revises: f1a2b3c4d5e6
Create Date: 2026-04-22 16:20:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c9d8e7f6a5b4"
down_revision: Union[str, Sequence[str], None] = "f1a2b3c4d5e6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_table_and_column_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(
            f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = current_schema() AND table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
        """
        )
    )


def _drop_column_if_table_and_column_exists(table: str, column: str) -> None:
    op.execute(
        sa.text(
            f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = current_schema() AND table_name = '{table}'
            ) AND EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} DROP COLUMN {column};
            END IF;
        END$$;
        """
        )
    )


def upgrade() -> None:
    _add_column_if_table_and_column_not_exists("chat_session", "created_from", "VARCHAR(50) NULL")


def downgrade() -> None:
    _drop_column_if_table_and_column_exists("chat_session", "created_from")
