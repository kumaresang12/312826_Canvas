"""Add tenant_id to journey and journey_chat_session tables

Revision ID: d4b2e8f1a7c3
Revises: 98532f2d006a
Create Date: 2026-03-26

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d4b2e8f1a7c3"
down_revision: Union[str, Sequence[str], None] = "98532f2d006a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add tenant_id (nullable) to journey
    op.execute(
        sa.text("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'journey'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'journey' AND column_name = 'tenant_id'
            ) THEN
                ALTER TABLE journey
                    ADD COLUMN tenant_id VARCHAR(255)
                    REFERENCES tenant(tenant_id);
            END IF;
        END$$;
    """)
    )

    # Add tenant_id (nullable) to journey_chat_session
    op.execute(
        sa.text("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'journey_chat_session'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'journey_chat_session' AND column_name = 'tenant_id'
            ) THEN
                ALTER TABLE journey_chat_session
                    ADD COLUMN tenant_id VARCHAR(255)
                    REFERENCES tenant(tenant_id);
            END IF;
        END$$;
    """)
    )

    # Backfill tenant_id on journey from linked chat_session
    op.execute(
        sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey_chat_session')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'chat_session')
            THEN
                UPDATE journey j
                SET tenant_id = cs.tenant_id
                FROM journey_chat_session jcs
                JOIN chat_session cs ON cs.chat_id = jcs.chat_id
                WHERE jcs.journey_id = j.journey_id
                  AND j.tenant_id IS NULL;
            END IF;
        END$$;
    """)
    )

    # Backfill tenant_id on journey_chat_session from linked chat_session
    op.execute(
        sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey_chat_session')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'chat_session')
            THEN
                UPDATE journey_chat_session jcs
                SET tenant_id = cs.tenant_id
                FROM chat_session cs
                WHERE cs.chat_id = jcs.chat_id
                  AND jcs.tenant_id IS NULL;
            END IF;
        END$$;
    """)
    )


def downgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey_chat_session') THEN
                ALTER TABLE journey_chat_session DROP COLUMN IF EXISTS tenant_id;
            END IF;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey') THEN
                ALTER TABLE journey DROP COLUMN IF EXISTS tenant_id;
            END IF;
        END$$;
    """))
