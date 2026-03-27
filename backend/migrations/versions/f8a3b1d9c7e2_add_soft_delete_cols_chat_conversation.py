"""add is_deleted and deleted_at to chat_session and conversation_history

Revision ID: f8a3b1d9c7e2
Revises: 2625916557e4
Create Date: 2026-03-27 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f8a3b1d9c7e2"
down_revision: Union[str, Sequence[str], None] = "2625916557e4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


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


def _column_exists(table: str, column: str) -> str:
    return (
        f"EXISTS (SELECT 1 FROM information_schema.columns "
        f"WHERE table_name = '{table}' AND column_name = '{column}')"
    )


_TABLES = ("chat_session", "conversation_history")


def upgrade() -> None:
    for table in _TABLES:
        # Step 1 – add column with server default (allows NULLable first)
        _add_column_if_not_exists(table, "is_deleted", "BOOLEAN DEFAULT false")

        # Step 2 – backfill any existing NULL rows
        op.execute(sa.text(f"""
            DO $$ BEGIN
                IF {_column_exists(table, 'is_deleted')} THEN
                    UPDATE {table} SET is_deleted = false WHERE is_deleted IS NULL;
                END IF;
            END$$;
        """))

        # Step 3 – now safe to enforce NOT NULL
        op.execute(sa.text(f"""
            DO $$ BEGIN
                IF {_column_exists(table, 'is_deleted')} THEN
                    ALTER TABLE {table} ALTER COLUMN is_deleted SET NOT NULL;
                    ALTER TABLE {table} ALTER COLUMN is_deleted SET DEFAULT false;
                END IF;
            END$$;
        """))

        # Step 4 – add deleted_at (nullable timestamp)
        _add_column_if_not_exists(
            table, "deleted_at", "TIMESTAMP WITH TIME ZONE"
        )


def downgrade() -> None:
    for table in _TABLES:
        op.execute(sa.text(
            f"ALTER TABLE {table} DROP COLUMN IF EXISTS deleted_at"
        ))
        op.execute(sa.text(
            f"ALTER TABLE {table} DROP COLUMN IF EXISTS is_deleted"
        ))
