"""added preferred_language to chat_session

Revision ID: 52ff7bc8ab67
Revises: 1c2d3e4f5a6b
Create Date: 2026-07-27 17:26:49.446824

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "52ff7bc8ab67"
down_revision: Union[str, Sequence[str], None] = "1c2d3e4f5a6b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(
            f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = current_schema() AND table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
        """
        )
    )


def _drop_column_if_exists(table: str, column: str) -> None:
    op.execute(
        sa.text(
            f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = current_schema() AND table_name = '{table}'
            ) AND EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} DROP COLUMN {column};
            END IF;
        END$$;
        """
        )
    )


def upgrade() -> None:
    _add_column_if_not_exists("chat_session", "preferred_language", "VARCHAR(35) NULL")


def downgrade() -> None:
    _drop_column_if_exists("chat_session", "preferred_language")
