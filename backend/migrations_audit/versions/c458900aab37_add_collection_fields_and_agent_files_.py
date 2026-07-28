"""add collection fields and agent files table

Revision ID: c458900aab37
Revises: c7910121f634
Create Date: 2026-07-28 12:45:15.696694

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c458900aab37'
down_revision: Union[str, Sequence[str], None] = 'c7910121f634'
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
    # agent_files table: create if it does not already exist (idempotent).
    op.execute(sa.text("""
        CREATE TABLE IF NOT EXISTS agent_files (
            file_id VARCHAR(255) NOT NULL,
            collection_id VARCHAR(255),
            agent_id UUID,
            status VARCHAR(50) DEFAULT 'Draft',
            failure_reason TEXT,
            file_name VARCHAR(500),
            file_size INTEGER,
            content_type VARCHAR(255),
            created_at TIMESTAMP WITH TIME ZONE NOT NULL,
            PRIMARY KEY (file_id),
            FOREIGN KEY (agent_id) REFERENCES agent(agent_id)
        )
    """))

    # agent table: add collection tracking columns (idempotent).
    _add_column_if_not_exists('agent', 'collection_id', 'VARCHAR(255)')
    _add_column_if_not_exists('agent', 'collection_status', 'VARCHAR(50)')


def downgrade() -> None:
    # agent table: drop collection tracking columns (idempotent).
    _drop_column_if_exists('agent', 'collection_status')
    _drop_column_if_exists('agent', 'collection_id')

    # agent_files table: drop if exists (idempotent).
    op.execute(sa.text("DROP TABLE IF EXISTS agent_files"))