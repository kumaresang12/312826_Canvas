"""add itsm filter columns to journey_template

Revision ID: d1e2f3a4b5c6
Revises: c3d4e5f6a7b8
Create Date: 2026-07-07 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "d1e2f3a4b5c6"
down_revision: Union[str, Sequence[str], None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_TABLE = "journey_template"
_NEW_COLUMNS = [
    "ticket_type",
    "tower",
    "sub_type",
    "tech_cluster",
    "compliance",
    "environment",
    "support_tier",
    "criticality",
    "geography",
    "autonomy_gate",
]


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
    for col in _NEW_COLUMNS:
        _add_column_if_not_exists(
            _TABLE, col, "JSONB NOT NULL DEFAULT '[]'::jsonb"
        )


def downgrade() -> None:
    for col in reversed(_NEW_COLUMNS):
        op.drop_column(_TABLE, col)
