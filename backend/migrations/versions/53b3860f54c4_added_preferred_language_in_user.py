"""added preferred_language in user

Revision ID: 53b3860f54c4
Revises: 52ff7bc8ab67
Create Date: 2026-07-30 16:58:21.408158

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "53b3860f54c4"
down_revision: Union[str, Sequence[str], None] = "52ff7bc8ab67"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add preferred_language to the user table.
    # Using a server DEFAULT of 'en' so Postgres backfills all existing rows
    # in a single metadata-only operation (no table rewrite on PG 11+).
    op.execute(
        sa.text("""
            DO $$ BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public'
                      AND table_name = 'user'
                      AND column_name = 'preferred_language'
                ) THEN
                    ALTER TABLE public."user"
                        ADD COLUMN preferred_language VARCHAR(35) NOT NULL DEFAULT 'en';
                END IF;
            END$$;
        """)
    )


def downgrade() -> None:
    op.execute(
        sa.text('ALTER TABLE public."user" DROP COLUMN IF EXISTS preferred_language')
    )
