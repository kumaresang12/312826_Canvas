"""Add document storage fields to conversation_history

Revision ID: f1204ced8cfc
Revises: 
Create Date: 2026-02-16 17:24:29.580435

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f1204ced8cfc'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
    """))


def upgrade() -> None:
    _add_column_if_not_exists(
        "conversation_history", "minio_bucket_name", "VARCHAR(255)"
    )
    _add_column_if_not_exists(
        "conversation_history", "document_path", "VARCHAR(1024)"
    )


def downgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'conversation_history') THEN
                ALTER TABLE conversation_history DROP COLUMN IF EXISTS document_path;
                ALTER TABLE conversation_history DROP COLUMN IF EXISTS minio_bucket_name;
            END IF;
        END$$;
    """))
