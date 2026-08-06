"""add chat_history context tracking columns to project_context

Revision ID: 3b8c9a2f5d1e
Revises: f8aba64586de
Create Date: 2026-05-21 09:00:00.000000

Adds support for tracking which chat history was converted into a project context.
Includes chat_session_id and boundary_message_id to allow toggling context on/off
and re-setting the boundary to different messages within the same session.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "3b8c9a2f5d1e"
down_revision: Union[str, Sequence[str], None] = "f8aba64586de"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    """Add a column to a table if it doesn't already exist."""
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
                  AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
    """))


def _drop_column_if_exists(table: str, column: str) -> None:
    """Drop a column from a table if it exists."""
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
                  AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} DROP COLUMN {column};
            END IF;
        END$$;
    """))


def upgrade() -> None:
    # Add chat_session_id to track the source chat session
    _add_column_if_not_exists(
        "project_context",
        "chat_session_id",
        "UUID DEFAULT NULL"
    )
    
    # Add boundary_message_id to track which message in the chat is the context boundary
    _add_column_if_not_exists(
        "project_context",
        "boundary_message_id",
        "VARCHAR(255) DEFAULT NULL"
    )
    
    # Create a unique index to ensure only one active boundary per (project_id, chat_session_id)
    # where boundary_message_id is not NULL (NULL indicates inactive/removed boundary)
    op.execute(sa.text("""
        CREATE UNIQUE INDEX IF NOT EXISTS idx_project_context_chat_boundary
        ON project_context (project_id, chat_session_id)
        WHERE chat_session_id IS NOT NULL
            AND boundary_message_id IS NOT NULL
            AND status = 'chat_history_boundary'
    """))


def downgrade() -> None:
    # Drop the unique index
    op.execute(sa.text("""
        DROP INDEX IF EXISTS idx_project_context_chat_boundary
    """))
    
    # Remove columns
    _drop_column_if_exists("project_context", "boundary_message_id")
    _drop_column_if_exists("project_context", "chat_session_id")
