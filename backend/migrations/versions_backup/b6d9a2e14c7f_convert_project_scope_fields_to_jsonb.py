"""convert project scope fields to jsonb

Revision ID: b6d9a2e14c7f
Revises: 8a9c1e2b3f4d
Create Date: 2026-03-11 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b6d9a2e14c7f"
down_revision: Union[str, Sequence[str], None] = "8a9c1e2b3f4d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _convert_to_jsonb_if_not_already(column_name: str) -> None:
    """Convert a text/varchar column to JSONB, skipping if already JSONB."""
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'project'
            ) AND EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'project'
                  AND column_name = '{column_name}'
                  AND data_type != 'jsonb'
            ) THEN
                ALTER TABLE project
                ALTER COLUMN {column_name} TYPE jsonb
                USING CASE
                    WHEN {column_name} IS NULL OR btrim({column_name}) = '' THEN '[]'::jsonb
                    WHEN left(btrim({column_name}), 1) = '[' THEN {column_name}::jsonb
                    ELSE to_jsonb(regexp_split_to_array({column_name}, '\\s*,\\s*'))
                END;
            END IF;
        END$$;
    """))


def upgrade() -> None:
    _convert_to_jsonb_if_not_already("services_in_scope")
    _convert_to_jsonb_if_not_already("industry")
    _convert_to_jsonb_if_not_already("models")


def downgrade() -> None:
    for col in ("models", "industry", "services_in_scope"):
        op.execute(sa.text(f"""
            DO $$ BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.tables
                    WHERE table_name = 'project'
                ) AND EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'project'
                      AND column_name = '{col}'
                      AND data_type = 'jsonb'
                ) THEN
                    ALTER TABLE project
                    ALTER COLUMN {col} TYPE text
                    USING CASE
                        WHEN {col} IS NULL THEN NULL
                        WHEN jsonb_typeof({col}) = 'array' THEN (
                            SELECT array_to_string(array_agg(elem), ',')
                            FROM jsonb_array_elements_text({col}) AS elem
                        )
                        ELSE trim(both '"' from {col}::text)
                    END;
                END IF;
            END$$;
        """))
