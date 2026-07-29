"""added upload id to agent files table

Revision ID: 0a8121753a12
Revises: c458900aab37
Create Date: 2026-07-28 18:11:34.466382

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0a8121753a12'
down_revision: Union[str, Sequence[str], None] = 'c458900aab37'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ---------------------------------------------------------------------------
# Idempotent helpers — use these instead of raw op.add_column / op.drop_column
# so migrations are safe to re-run and work regardless of whether init_db
# (create_all) has already created the schema.
# ---------------------------------------------------------------------------

def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
    """))


def _drop_column_if_exists(table: str, column: str) -> None:
    op.execute(sa.text(
        f"ALTER TABLE {table} DROP COLUMN IF EXISTS {column}"
    ))


def upgrade() -> None:
    # agent_files table: add upload_id column (idempotent).
    _add_column_if_not_exists('agent_files', 'upload_id', 'VARCHAR(255)')


def downgrade() -> None:
    # agent_files table: drop upload_id column (idempotent).
    _drop_column_if_exists('agent_files', 'upload_id')