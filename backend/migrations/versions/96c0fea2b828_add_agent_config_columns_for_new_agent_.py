"""add agent config columns for new agent builder changes to agent table

Revision ID: 96c0fea2b828
Revises: 830177f13049
Create Date: 2026-07-02 12:32:31.934924

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '96c0fea2b828'
down_revision: Union[str, Sequence[str], None] = '830177f13049'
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
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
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
    # Agent table: add new agent builder configuration columns (idempotent).
    _add_column_if_not_exists('agent', 'domain', 'TEXT')
    _add_column_if_not_exists('agent', 'environment', 'TEXT')
    _add_column_if_not_exists('agent', 'business_goal', 'TEXT')
    _add_column_if_not_exists('agent', 'target_audience', 'TEXT')
    _add_column_if_not_exists('agent', 'agent_pattern', 'VARCHAR(200)')
    _add_column_if_not_exists('agent', 'agent_users', 'JSONB')
    _add_column_if_not_exists('agent', 'success_metrics', 'JSONB')
    _add_column_if_not_exists('agent', 'tone', 'VARCHAR(100)')
    _add_column_if_not_exists('agent', 'style', 'VARCHAR(100)')
    _add_column_if_not_exists('agent', 'effective_instructions', 'TEXT')
    _add_column_if_not_exists('agent', 'prompt_health', 'JSONB')


def downgrade() -> None:
    # Agent table: drop new agent builder configuration columns (idempotent).
    _drop_column_if_exists('agent', 'prompt_health')
    _drop_column_if_exists('agent', 'effective_instructions')
    _drop_column_if_exists('agent', 'style')
    _drop_column_if_exists('agent', 'tone')
    _drop_column_if_exists('agent', 'success_metrics')
    _drop_column_if_exists('agent', 'agent_users')
    _drop_column_if_exists('agent', 'agent_pattern')
    _drop_column_if_exists('agent', 'target_audience')
    _drop_column_if_exists('agent', 'business_goal')
    _drop_column_if_exists('agent', 'environment')
    _drop_column_if_exists('agent', 'domain')