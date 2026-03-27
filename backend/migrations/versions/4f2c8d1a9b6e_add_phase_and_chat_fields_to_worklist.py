"""add phase and chat fields to worklist

Revision ID: 4f2c8d1a9b6e
Revises: 0dbefd93031e, f5e9a2c1d3b7
Create Date: 2026-03-27 13:30:00.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "4f2c8d1a9b6e"
down_revision: Union[str, Sequence[str], None] = ("0dbefd93031e", "f5e9a2c1d3b7")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS chat_id UUID")
    op.execute("ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS phase_id VARCHAR(255)")
    op.execute("ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS phase_name VARCHAR(255)")
    op.execute("ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS message VARCHAR(2000)")
    op.execute(
        """
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1
                FROM pg_constraint
                WHERE conname = 'fk_worklist_task_chat_id'
            ) THEN
                ALTER TABLE worklist_task
                ADD CONSTRAINT fk_worklist_task_chat_id
                FOREIGN KEY (chat_id)
                REFERENCES chat_session (chat_id)
                ON DELETE SET NULL;
            END IF;
        END
        $$;
        """
    )


def downgrade() -> None:
    op.execute("ALTER TABLE worklist_task DROP CONSTRAINT IF EXISTS fk_worklist_task_chat_id")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS message")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS phase_name")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS phase_id")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS chat_id")
