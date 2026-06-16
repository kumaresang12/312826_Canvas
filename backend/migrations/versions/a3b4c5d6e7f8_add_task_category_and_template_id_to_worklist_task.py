"""Add task_category and template_id columns to worklist_task

Revision ID: a3b4c5d6e7f8
Revises: c1d2e3f4a5b6
Create Date: 2026-06-16 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a3b4c5d6e7f8"
down_revision: Union[str, Sequence[str], None] = "c1d2e3f4a5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = '{table}'
                  AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
        """)
    )


def upgrade() -> None:
    # task_category distinguishes regular step tasks ('step') from
    # template approval requests ('template_approval').
    _add_column_if_not_exists(
        "worklist_task",
        "task_category",
        "VARCHAR(50) NOT NULL DEFAULT 'step'",
    )

    # template_id links a template_approval task back to the journey_template row.
    # Nullable so regular step tasks carry NULL here without issue.
    _add_column_if_not_exists(
        "worklist_task",
        "template_id",
        "UUID REFERENCES journey_template(template_id) ON DELETE SET NULL",
    )

    # Index to make template-approval worklist lookups fast.
    op.execute(
        sa.text("""
        CREATE INDEX IF NOT EXISTS ix_worklist_task_category
            ON worklist_task (tenant_id, task_category, assignee_user_id);
        """)
    )


def downgrade() -> None:
    op.execute(
        sa.text("DROP INDEX IF EXISTS ix_worklist_task_category;")
    )
    op.execute(
        sa.text("ALTER TABLE worklist_task DROP COLUMN IF EXISTS template_id;")
    )
    op.execute(
        sa.text("ALTER TABLE worklist_task DROP COLUMN IF EXISTS task_category;")
    )
