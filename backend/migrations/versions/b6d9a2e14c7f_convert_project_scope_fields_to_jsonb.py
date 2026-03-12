"""convert project scope fields to jsonb

Revision ID: b6d9a2e14c7f
Revises: 8a9c1e2b3f4d
Create Date: 2026-03-11 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b6d9a2e14c7f"
down_revision: Union[str, Sequence[str], None] = "8a9c1e2b3f4d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _convert_string_column_to_jsonb_array(column_name: str) -> None:
    op.execute(
        sa.text(
            f"""
            ALTER TABLE project
            ALTER COLUMN {column_name} TYPE jsonb
            USING CASE
                WHEN {column_name} IS NULL OR btrim({column_name}) = '' THEN '[]'::jsonb
                WHEN left(btrim({column_name}), 1) = '[' THEN {column_name}::jsonb
                ELSE to_jsonb(regexp_split_to_array({column_name}, '\\s*,\\s*'))
            END
            """
        )
    )


def _convert_jsonb_array_column_to_string(column_name: str) -> None:
    op.execute(
        sa.text(
            f"""
            ALTER TABLE project
            ALTER COLUMN {column_name} TYPE text
            USING CASE
                WHEN {column_name} IS NULL THEN NULL
                WHEN jsonb_typeof({column_name}) = 'array' THEN (
                    SELECT array_to_string(array_agg(elem), ',')
                    FROM jsonb_array_elements_text({column_name}) AS elem
                )
                ELSE trim(both '"' from {column_name}::text)
            END
            """
        )
    )


def upgrade() -> None:
    _convert_string_column_to_jsonb_array("services_in_scope")
    _convert_string_column_to_jsonb_array("industry")
    _convert_string_column_to_jsonb_array("models")



def downgrade() -> None:
    _convert_jsonb_array_column_to_string("models")
    _convert_jsonb_array_column_to_string("industry")
    _convert_jsonb_array_column_to_string("services_in_scope")
