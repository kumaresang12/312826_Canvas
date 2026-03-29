"""add phase and chat fields to worklist

Revision ID: 4f2c8d1a9b6e
Revises: merge_0dbef_f5e9
Create Date: 2026-03-27 13:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "4f2c8d1a9b6e"
down_revision: Union[str, Sequence[str], None] = "merge_0dbef_f5e9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task') THEN
                ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS chat_id UUID;
                ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS phase_id VARCHAR(255);
                ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS phase_name VARCHAR(255);
                ALTER TABLE worklist_task ADD COLUMN IF NOT EXISTS message VARCHAR(2000);
            END IF;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'chat_session')
               AND NOT EXISTS (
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
    """))


def downgrade() -> None:
    op.execute("ALTER TABLE worklist_task DROP CONSTRAINT IF EXISTS fk_worklist_task_chat_id")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS message")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS phase_name")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS phase_id")
    op.execute("ALTER TABLE worklist_task DROP COLUMN IF EXISTS chat_id")
