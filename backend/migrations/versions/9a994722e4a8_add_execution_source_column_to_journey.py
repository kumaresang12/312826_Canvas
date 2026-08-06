"""add execution_source column to journey

Revision ID: 9a994722e4a8
Revises: 5aa4b6faf53f
Create Date: 2026-06-23 18:16:12.066067

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "9a994722e4a8"
down_revision: Union[str, Sequence[str], None] = "5aa4b6faf53f"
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
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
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
        "journey", "execution_source", "VARCHAR(50)"
    )


def downgrade() -> None:
    _drop_column_if_exists("journey", "execution_source")
