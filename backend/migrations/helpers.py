"""Canonical schema-agnostic migration helpers.

All helpers use current_schema() so they target whatever schema
search_path resolves to at migration time (canvas_backend in production).
Import these instead of copy-pasting inline DO $$ blocks.
"""

import sqlalchemy as sa
from alembic import op


def add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    table_ = table.replace("'", "''")
    column_ = column.replace("'", "''")
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = '{table_}'
                  AND column_name = '{column_}'
            ) THEN
                EXECUTE format(
                    'ALTER TABLE %I ADD COLUMN %I %s',
                    '{table_}',
                    '{column_}',
                    $_def_${definition}$_def_$
                );
            END IF;
        END$$;
    """))


def drop_column_if_exists(table: str, column: str) -> None:
    op.execute(sa.text(f"ALTER TABLE {table} DROP COLUMN IF EXISTS {column}"))


def add_column_if_table_and_column_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
                  AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
    """))


def drop_column_if_table_and_column_exists(table: str, column: str) -> None:
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
            ) AND EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
                  AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} DROP COLUMN {column};
            END IF;
        END$$;
    """))