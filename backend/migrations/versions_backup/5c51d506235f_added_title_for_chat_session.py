"""added title for chat session

Revision ID: 5c51d506235f
Revises: f1204ced8cfc
Create Date: 2026-02-18 12:47:43.106447

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '5c51d506235f'
down_revision: Union[str, Sequence[str], None] = 'f1204ced8cfc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'chat_session'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'chat_session' AND column_name = 'title'
            ) THEN
                ALTER TABLE chat_session ADD COLUMN title VARCHAR(255);
            END IF;
        END$$;
    """))


def downgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'chat_session') THEN
                ALTER TABLE chat_session DROP COLUMN IF EXISTS title;
            END IF;
        END$$;
    """))
