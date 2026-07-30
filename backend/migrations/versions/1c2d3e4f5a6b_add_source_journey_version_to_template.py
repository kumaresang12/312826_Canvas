"""add source journey version provenance to journey templates

Revision ID: 1c2d3e4f5a6b
Revises: 0b997933d735
Create Date: 2026-07-27 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "1c2d3e4f5a6b"
down_revision: Union[str, Sequence[str], None] = "0b997933d735"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            "ALTER TABLE journey_template "
            "ADD COLUMN IF NOT EXISTS source_journey_version_id UUID"
        )
    )
    op.execute(
        sa.text(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_constraint
                    WHERE conname = 'fk_journey_template_source_journey_version_id'
                      AND conrelid = 'journey_template'::regclass
                ) THEN
                    ALTER TABLE journey_template
                        ADD CONSTRAINT fk_journey_template_source_journey_version_id
                        FOREIGN KEY (source_journey_version_id)
                        REFERENCES journey_version (journey_version_id)
                        ON DELETE SET NULL;
                END IF;
            END$$;
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            "ALTER TABLE journey_template "
            "DROP CONSTRAINT IF EXISTS fk_journey_template_source_journey_version_id"
        )
    )
    op.execute(
        sa.text(
            "ALTER TABLE journey_template "
            "DROP COLUMN IF EXISTS source_journey_version_id"
        )
    )
