"""add mode column to journey_template

Revision ID: 7c2a5d9e1f0b
Revises: f8ff3c28ceb4
Create Date: 2026-05-10 12:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "7c2a5d9e1f0b"
down_revision: Union[str, Sequence[str], None] = "f8ff3c28ceb4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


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


def upgrade() -> None:
    _add_column_if_not_exists(
        "journey_template",
        "mode",
        "VARCHAR(20) NOT NULL DEFAULT 'ask'",
    )


def downgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey_template DROP COLUMN IF EXISTS mode"))
