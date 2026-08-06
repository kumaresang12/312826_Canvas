"""add source_type and repo_config columns to journey

Revision ID: b7c9d1e2f3a4
Revises: a1b2c3d4e5f6
Create Date: 2026-04-15 12:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b7c9d1e2f3a4"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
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
    _add_column_if_table_and_column_not_exists("journey", "source_type", "VARCHAR(20) NULL")
    _add_column_if_table_and_column_not_exists("journey", "repo_config", "JSONB NULL")


def downgrade() -> None:
    _drop_column_if_table_and_column_exists("journey", "repo_config")
    _drop_column_if_table_and_column_exists("journey", "source_type")
