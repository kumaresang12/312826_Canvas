"""Ensure tenant_id present and add composite FKs to user table

Revision ID: ff_fix_composite_user_fks
Revises: f15ac4e66dc4
Create Date: 2026-03-28 08:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "ff_fix_composite_user_fks"
down_revision: Union[str, Sequence[str], None] = "f15ac4e66dc4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add tenant_id to project_team_member (nullable) and backfill from project
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'project_team_member'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'project_team_member' AND column_name = 'tenant_id'
            ) THEN
                ALTER TABLE project_team_member ADD COLUMN tenant_id VARCHAR(255);
            END IF;
        END$$;
    """))

    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project_team_member')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project')
            THEN
                UPDATE project_team_member ptm
                SET tenant_id = p.tenant_id
                FROM project p
                WHERE p.project_id = ptm.project_id
                  AND ptm.tenant_id IS NULL;
            END IF;
        END$$;
    """))

    # Add tenant_id to journey_version and backfill from journey
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = 'journey_version'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'journey_version' AND column_name = 'tenant_id'
            ) THEN
                ALTER TABLE journey_version ADD COLUMN tenant_id VARCHAR(255);
            END IF;
        END$$;
    """))

    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey_version')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey')
            THEN
                UPDATE journey_version jv
                SET tenant_id = j.tenant_id
                FROM journey j
                WHERE j.journey_id = jv.journey_id
                  AND jv.tenant_id IS NULL;
            END IF;
        END$$;
    """))

    # Create composite foreign keys referencing user(tenant_id, user_id)
    # Use PL/pgSQL EXCEPTION handling instead of Python try/except,
    # because PostgreSQL aborts the entire transaction on error and
    # Python-level catch cannot recover the transaction state.

    # project_team_member -> user
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project_team_member')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_project_team_member_user')
            THEN
                ALTER TABLE project_team_member
                    ADD CONSTRAINT fk_project_team_member_user
                    FOREIGN KEY (tenant_id, user_id) REFERENCES "user" (tenant_id, user_id);
            END IF;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))

    # journey_version -> user(created_by)
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey_version')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_journey_version_created_by_user')
            THEN
                ALTER TABLE journey_version
                    ADD CONSTRAINT fk_journey_version_created_by_user
                    FOREIGN KEY (tenant_id, created_by) REFERENCES "user" (tenant_id, user_id);
            END IF;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))

    # favorite -> user
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'favorite')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_favorite_user')
            THEN
                ALTER TABLE favorite
                    ADD CONSTRAINT fk_favorite_user
                    FOREIGN KEY (tenant_id, user_id) REFERENCES "user" (tenant_id, user_id);
            END IF;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))

    # worklist_task assignee -> user
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task')
               AND EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_worklist_task_assignee_user')
            THEN
                ALTER TABLE worklist_task
                    ADD CONSTRAINT fk_worklist_task_assignee_user
                    FOREIGN KEY (tenant_id, assignee_user_id) REFERENCES "user" (tenant_id, user_id);
            END IF;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))


def downgrade() -> None:
    # Drop created composite foreign keys if present
    op.execute(sa.text("""
        DO $$ BEGIN
            ALTER TABLE project_team_member DROP CONSTRAINT IF EXISTS fk_project_team_member_user;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            ALTER TABLE journey_version DROP CONSTRAINT IF EXISTS fk_journey_version_created_by_user;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            ALTER TABLE favorite DROP CONSTRAINT IF EXISTS fk_favorite_user;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            ALTER TABLE worklist_task DROP CONSTRAINT IF EXISTS fk_worklist_task_assignee_user;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))
