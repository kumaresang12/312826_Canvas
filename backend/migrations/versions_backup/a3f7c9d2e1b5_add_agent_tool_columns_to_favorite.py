"""Add agent_id, tool_id and entity timestamp columns to favorite

Revision ID: a3f7c9d2e1b5
Revises: e10f8a2c5b34
Create Date: 2026-03-24 00:00:00.000000

Adds the agent_id, tool_id, entity_created_at and entity_updated_at columns
that the Favorite model defines but were never migrated into the database.
All DDL is idempotent (IF NOT EXISTS / DROP IF EXISTS).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a3f7c9d2e1b5"
down_revision: Union[str, Sequence[str], None] = "e10f8a2c5b34"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(
            f"""
            DO $$
            BEGIN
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
            """
        )
    )


def upgrade() -> None:
    # 1. New entity-id columns
    _add_column_if_not_exists("favorite", "agent_id", "UUID")
    _add_column_if_not_exists("favorite", "tool_id", "UUID")

    # 2. Timestamp columns that track the underlying entity's own timestamps
    _add_column_if_not_exists("favorite", "entity_created_at", "TIMESTAMPTZ")
    _add_column_if_not_exists("favorite", "entity_updated_at", "TIMESTAMPTZ")

    # 3. Drop the old check constraint (may only cover project/chat_session)
    #    and recreate it to include agent and tool variants.
    op.execute(
        sa.text(
            """
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.table_constraints
                    WHERE table_name = 'favorite'
                      AND constraint_name = 'ck_favorite_entity_reference'
                ) THEN
                    ALTER TABLE favorite DROP CONSTRAINT ck_favorite_entity_reference;
                END IF;
            END$$;
            """
        )
    )

    op.execute(
        sa.text(
            """
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.tables
                    WHERE table_name = 'favorite'
                ) AND NOT EXISTS (
                    SELECT 1 FROM information_schema.table_constraints
                    WHERE table_name = 'favorite'
                      AND constraint_name = 'ck_favorite_entity_reference'
                ) THEN
                    ALTER TABLE favorite ADD CONSTRAINT ck_favorite_entity_reference CHECK (
                        (entity_type = 'project'      AND project_id      IS NOT NULL AND chat_session_id IS NULL AND agent_id IS NULL AND tool_id IS NULL)
                        OR
                        (entity_type = 'chat_session' AND chat_session_id IS NOT NULL AND project_id      IS NULL AND agent_id IS NULL AND tool_id IS NULL)
                        OR
                        (entity_type = 'agent'        AND agent_id        IS NOT NULL AND project_id      IS NULL AND chat_session_id IS NULL AND tool_id IS NULL)
                        OR
                        (entity_type = 'tool'         AND tool_id         IS NOT NULL AND project_id      IS NULL AND chat_session_id IS NULL AND agent_id IS NULL)
                    );
                END IF;
            END$$;
            """
        )
    )

    # 4. Partial unique indexes for agent and tool (match model __table_args__)
    op.execute(
        sa.text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'favorite')
                   AND NOT EXISTS (
                    SELECT 1 FROM pg_indexes
                    WHERE tablename = 'favorite' AND indexname = 'uq_favorite_agent'
                ) THEN
                    CREATE UNIQUE INDEX uq_favorite_agent
                        ON favorite (tenant_id, user_id, agent_id)
                        WHERE entity_type = 'agent' AND agent_id IS NOT NULL;
                END IF;
            END$$;
            """
        )
    )

    op.execute(
        sa.text(
            """
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'favorite')
                   AND NOT EXISTS (
                    SELECT 1 FROM pg_indexes
                    WHERE tablename = 'favorite' AND indexname = 'uq_favorite_tool'
                ) THEN
                    CREATE UNIQUE INDEX uq_favorite_tool
                        ON favorite (tenant_id, user_id, tool_id)
                        WHERE entity_type = 'tool' AND tool_id IS NOT NULL;
                END IF;
            END$$;
            """
        )
    )


def downgrade() -> None:
    # Drop indexes
    op.execute(sa.text("DROP INDEX IF EXISTS uq_favorite_tool;"))
    op.execute(sa.text("DROP INDEX IF EXISTS uq_favorite_agent;"))

    # Restore the pre-agent/tool check constraint
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'favorite') THEN
                ALTER TABLE favorite DROP CONSTRAINT IF EXISTS ck_favorite_entity_reference;
                ALTER TABLE favorite ADD CONSTRAINT ck_favorite_entity_reference CHECK (
                    (entity_type = 'project'      AND project_id      IS NOT NULL AND chat_session_id IS NULL)
                    OR
                    (entity_type = 'chat_session' AND chat_session_id IS NOT NULL AND project_id      IS NULL)
                );
            END IF;
        END$$;
    """))

    # Drop added columns
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'favorite') THEN
                ALTER TABLE favorite DROP COLUMN IF EXISTS entity_updated_at;
                ALTER TABLE favorite DROP COLUMN IF EXISTS entity_created_at;
                ALTER TABLE favorite DROP COLUMN IF EXISTS tool_id;
                ALTER TABLE favorite DROP COLUMN IF EXISTS agent_id;
            END IF;
        END$$;
    """))
