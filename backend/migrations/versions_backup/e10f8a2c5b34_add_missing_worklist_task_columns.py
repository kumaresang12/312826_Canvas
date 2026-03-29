"""add missing worklist_task columns

Revision ID: e10f8a2c5b34
Revises: d91e7f3c4a21
Create Date: 2026-03-23 20:00:00.000000

Idempotent migration that adds any worklist_task columns that may be absent
because the table was created by init_db before the full column set was defined.
All statements use IF NOT EXISTS so re-running is safe.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "e10f8a2c5b34"
down_revision: Union[str, Sequence[str], None] = "d91e7f3c4a21"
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
    # Core scope columns (commonly missing when table was created early)
    _add_column_if_not_exists(
        "worklist_task", "assignee_user_id",
        "VARCHAR(255) NOT NULL DEFAULT ''",
    )
    _add_column_if_not_exists(
        "worklist_task", "project_id",
        "UUID",
    )
    _add_column_if_not_exists(
        "worklist_task", "journey_id",
        "UUID",
    )
    _add_column_if_not_exists(
        "worklist_task", "step_id",
        "VARCHAR(255)",
    )

    # Display snapshot columns
    _add_column_if_not_exists(
        "worklist_task", "project_name",
        "VARCHAR(255)",
    )
    _add_column_if_not_exists(
        "worklist_task", "client_name",
        "VARCHAR(255)",
    )
    _add_column_if_not_exists(
        "worklist_task", "step_name",
        "VARCHAR(255)",
    )

    # Task classification
    _add_column_if_not_exists(
        "worklist_task", "task_type",
        "VARCHAR(32) NOT NULL DEFAULT 'Review'",
    )
    _add_column_if_not_exists(
        "worklist_task", "status",
        "VARCHAR(32) NOT NULL DEFAULT 'pending'",
    )

    # Timestamps
    _add_column_if_not_exists(
        "worklist_task", "due_date",
        "TIMESTAMP WITH TIME ZONE",
    )
    _add_column_if_not_exists(
        "worklist_task", "assigned_at",
        "TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()",
    )
    _add_column_if_not_exists(
        "worklist_task", "completed_at",
        "TIMESTAMP WITH TIME ZONE",
    )

    # Soft-delete / validity flags
    _add_column_if_not_exists(
        "worklist_task", "is_valid",
        "BOOLEAN NOT NULL DEFAULT TRUE",
    )
    _add_column_if_not_exists(
        "worklist_task", "is_deleted",
        "BOOLEAN NOT NULL DEFAULT FALSE",
    )
    _add_column_if_not_exists(
        "worklist_task", "deleted_at",
        "TIMESTAMP WITH TIME ZONE",
    )

    # Audit timestamps
    _add_column_if_not_exists(
        "worklist_task", "created_at",
        "TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()",
    )
    _add_column_if_not_exists(
        "worklist_task", "updated_at",
        "TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()",
    )

    # Remove the DEFAULT '' placeholder on assignee_user_id (was only needed to
    # allow NOT NULL on an existing table with rows; real rows must supply a value)
    op.execute(
        sa.text("""
            DO $$ BEGIN
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task') THEN
                    ALTER TABLE worklist_task ALTER COLUMN assignee_user_id DROP DEFAULT;
                END IF;
            END$$;
        """)
    )

    # Add missing indexes if they don't exist yet
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task') THEN
                CREATE INDEX IF NOT EXISTS ix_worklist_scope_status_assigned
                    ON worklist_task (tenant_id, assignee_user_id, status, assigned_at);
                CREATE INDEX IF NOT EXISTS ix_worklist_project_filter
                    ON worklist_task (tenant_id, project_id, status, assigned_at);
                CREATE INDEX IF NOT EXISTS ix_worklist_task_type_filter
                    ON worklist_task (tenant_id, task_type, status, assigned_at);
                CREATE INDEX IF NOT EXISTS ix_worklist_client_name
                    ON worklist_task (tenant_id, client_name);
            END IF;
        END$$;
    """))


def downgrade() -> None:
    # Indexes
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_client_name"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_task_type_filter"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_project_filter"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_scope_status_assigned"))

    # Columns (drop only the ones we added here)
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task') THEN
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS updated_at;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS created_at;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS deleted_at;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS is_deleted;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS is_valid;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS completed_at;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS assigned_at;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS due_date;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS status;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS task_type;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS step_name;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS client_name;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS project_name;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS step_id;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS journey_id;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS project_id;
                ALTER TABLE worklist_task DROP COLUMN IF EXISTS assignee_user_id;
            END IF;
        END$$;
    """))
