"""sync models with database

Revision ID: 98532f2d006a
Revises: b4a1c7e9f230
Create Date: 2026-03-26 13:35:41.307321

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "98532f2d006a"
down_revision: Union[str, Sequence[str], None] = "b4a1c7e9f230"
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


def _column_exists(table: str, column: str) -> str:
    """Returns a PL/pgSQL IF condition that checks table and column existence."""
    return (
        f"EXISTS (SELECT 1 FROM information_schema.tables "
        f"WHERE table_name = '{table}') AND "
        f"EXISTS (SELECT 1 FROM information_schema.columns "
        f"WHERE table_name = '{table}' AND column_name = '{column}')"
    )


def upgrade() -> None:
    _add_column_if_not_exists(
        "conversation_history", "time_taken_ms", "INTEGER"
    )

    # Ensure is_deleted exists, backfill NULLs, then make NOT NULL
    _add_column_if_not_exists(
        "project", "is_deleted", "BOOLEAN NOT NULL DEFAULT false"
    )
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF {_column_exists('project', 'is_deleted')} THEN
                UPDATE project SET is_deleted = false WHERE is_deleted IS NULL;
                ALTER TABLE project ALTER COLUMN is_deleted SET NOT NULL;
                ALTER TABLE project ALTER COLUMN is_deleted SET DEFAULT false;
            END IF;
        END$$;
    """))

    # Ensure title exists, backfill NULLs, then make NOT NULL
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF {_column_exists('project', 'title')} THEN
                UPDATE project SET title = '' WHERE title IS NULL;
                ALTER TABLE project ALTER COLUMN title SET NOT NULL;
            END IF;
        END$$;
    """))

    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project') THEN
                CREATE INDEX IF NOT EXISTS ix_project_title ON project (title);
            END IF;
        END$$;
    """))

    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project') THEN
                ALTER TABLE project DROP COLUMN IF EXISTS purpose;
                ALTER TABLE project DROP COLUMN IF EXISTS services_in_scope;
            END IF;
        END$$;
    """))


def downgrade() -> None:
    _add_column_if_not_exists("project", "services_in_scope", "TEXT")
    _add_column_if_not_exists("project", "purpose", "TEXT")
    op.execute(sa.text("DROP INDEX IF EXISTS ix_project_title"))
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF {_column_exists('project', 'is_deleted')} THEN
                ALTER TABLE project ALTER COLUMN is_deleted DROP NOT NULL;
            END IF;
        END$$;
    """))
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF {_column_exists('project', 'title')} THEN
                ALTER TABLE project ALTER COLUMN title DROP NOT NULL;
            END IF;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'conversation_history') THEN
                ALTER TABLE conversation_history DROP COLUMN IF EXISTS time_taken_ms;
            END IF;
        END$$;
    """))
