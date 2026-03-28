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
    # project_team_member
    try:
        op.create_foreign_key(
            "fk_project_team_member_user",
            "project_team_member",
            "user",
            ["tenant_id", "user_id"],
            ["tenant_id", "user_id"],
            ondelete=None,
        )
    except Exception:
        # ignore if already exists or cannot be created
        pass

    # journey_version -> user(created_by)
    try:
        op.create_foreign_key(
            "fk_journey_version_created_by_user",
            "journey_version",
            "user",
            ["tenant_id", "created_by"],
            ["tenant_id", "user_id"],
        )
    except Exception:
        pass

    # favorite -> user
    try:
        op.create_foreign_key(
            "fk_favorite_user",
            "favorite",
            "user",
            ["tenant_id", "user_id"],
            ["tenant_id", "user_id"],
        )
    except Exception:
        pass

    # worklist_task assignee -> user
    try:
        op.create_foreign_key(
            "fk_worklist_task_assignee_user",
            "worklist_task",
            "user",
            ["tenant_id", "assignee_user_id"],
            ["tenant_id", "user_id"],
        )
    except Exception:
        pass


def downgrade() -> None:
    # Drop created composite foreign keys if present
    for fk in (
        "fk_project_team_member_user",
        "fk_journey_version_created_by_user",
        "fk_favorite_user",
        "fk_worklist_task_assignee_user",
    ):
        try:
            op.drop_constraint(fk, table_name=None, type_="foreignkey")
        except Exception:
            pass
