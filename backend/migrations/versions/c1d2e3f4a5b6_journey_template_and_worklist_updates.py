"""journey_template, journey, and worklist_task schema updates

Consolidates all template admin-flow migrations into one:
  1. rename title->template_name, template_prompt->template_description;
     add tags, visibility, status, version, creator_id, creator_name,
     is_archived, approver_comments, approver_id, approver_name,
     source_journey_id, new_journey_id to journey_template
  2. add task_category and template_id columns + index to worklist_task
  3. add approved_journey_version_id, pending_journey_version_id,
     em_template_id to journey_template (admin-flow version tracking)
  4. add type (varchar(20) default 'journey') and no_execute (boolean
     default false) to journey

Revision ID: c1d2e3f4a5b6
Revises: 5aa4b6faf53f
Create Date: 2026-06-17 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c1d2e3f4a5b6"
down_revision: Union[str, Sequence[str], None] = "5aa4b6faf53f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _rename_column_if_exists(table: str, old_name: str, new_name: str) -> None:
    """Rename a column only when the old name exists and the new name does not."""
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name   = '{table}'
                  AND column_name  = '{old_name}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name   = '{table}'
                  AND column_name  = '{new_name}'
            ) THEN
                ALTER TABLE {table} RENAME COLUMN {old_name} TO {new_name};
            END IF;
        END$$;
        """)
    )


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name   = '{table}'
                  AND column_name  = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
        """)
    )


def _drop_column_if_exists(table: str, column: str) -> None:
    op.execute(sa.text(f"ALTER TABLE {table} DROP COLUMN IF EXISTS {column}"))


# ---------------------------------------------------------------------------
# upgrade
# ---------------------------------------------------------------------------

def upgrade() -> None:
    # ── 1. journey_template — column renames ────────────────────────────────
    _rename_column_if_exists("journey_template", "title", "template_name")
    _rename_column_if_exists("journey_template", "template_prompt", "template_description")

    # ── 2. journey_template — new columns ───────────────────────────────────
    _add_column_if_not_exists(
        "journey_template", "tags",
        "JSONB NOT NULL DEFAULT '[]'::jsonb",
    )
    _add_column_if_not_exists(
        "journey_template", "visibility",
        "VARCHAR(20) NOT NULL DEFAULT 'private'",
    )
    _add_column_if_not_exists(
        "journey_template", "status",
        "VARCHAR(50)",
    )
    _add_column_if_not_exists(
        "journey_template", "version",
        "INTEGER NOT NULL DEFAULT 1",
    )
    _add_column_if_not_exists(
        "journey_template", "creator_id",
        "VARCHAR(255)",
    )
    _add_column_if_not_exists(
        "journey_template", "creator_name",
        "VARCHAR(255)",
    )
    _add_column_if_not_exists(
        "journey_template", "is_archived",
        "BOOLEAN NOT NULL DEFAULT false",
    )
    _add_column_if_not_exists(
        "journey_template", "approver_comments",
        "TEXT",
    )
    _add_column_if_not_exists(
        "journey_template", "approver_id",
        "VARCHAR(255)",
    )
    _add_column_if_not_exists(
        "journey_template", "approver_name",
        "VARCHAR(255)",
    )
    _add_column_if_not_exists(
        "journey_template", "source_journey_id",
        "UUID",
    )
    _add_column_if_not_exists(
        "journey_template", "new_journey_id",
        "UUID",
    )

    # ── 3. worklist_task — new columns ──────────────────────────────────────
    # task_category distinguishes regular step tasks ('step') from
    # template approval requests ('template_approval').
    _add_column_if_not_exists(
        "worklist_task", "task_category",
        "VARCHAR(50) NOT NULL DEFAULT 'step'",
    )

    # template_id links a template_approval task back to the journey_template row.
    # Nullable so regular step tasks carry NULL here without issue.
    _add_column_if_not_exists(
        "worklist_task", "template_id",
        "UUID REFERENCES journey_template(template_id) ON DELETE SET NULL",
    )

    # Index to make template-approval worklist lookups fast.
    op.execute(
        sa.text("""
        CREATE INDEX IF NOT EXISTS ix_worklist_task_category
            ON worklist_task (tenant_id, task_category, assignee_user_id);
        """)
    )

    # ── 4. journey_template — admin-flow version tracking columns ───────────
    _add_column_if_not_exists(
        "journey_template", "approved_journey_version_id",
        "UUID REFERENCES journey_version(journey_version_id) ON DELETE SET NULL",
    )
    _add_column_if_not_exists(
        "journey_template", "pending_journey_version_id",
        "UUID REFERENCES journey_version(journey_version_id) ON DELETE SET NULL",
    )
    _add_column_if_not_exists(
        "journey_template", "em_template_id",
        "TEXT",
    )

    # ── 5. journey — type and no_execute columns ─────────────────────────────
    _add_column_if_not_exists(
        "journey", "type",
        "VARCHAR(20) NOT NULL DEFAULT 'journey'",
    )
    _add_column_if_not_exists(
        "journey", "no_execute",
        "BOOLEAN NOT NULL DEFAULT false",
    )


# ---------------------------------------------------------------------------
# downgrade
# ---------------------------------------------------------------------------

def downgrade() -> None:
    # ── 5. journey ──────────────────────────────────────────────────────────
    _drop_column_if_exists("journey", "no_execute")
    _drop_column_if_exists("journey", "type")

    # ── 4. journey_template — admin-flow version tracking ───────────────────
    _drop_column_if_exists("journey_template", "em_template_id")
    _drop_column_if_exists("journey_template", "pending_journey_version_id")
    _drop_column_if_exists("journey_template", "approved_journey_version_id")

    # ── 3. worklist_task ────────────────────────────────────────────────────
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_task_category;"))
    _drop_column_if_exists("worklist_task", "template_id")
    _drop_column_if_exists("worklist_task", "task_category")

    # ── 2. journey_template — drop new columns ───────────────────────────────
    _drop_column_if_exists("journey_template", "new_journey_id")
    _drop_column_if_exists("journey_template", "source_journey_id")
    _drop_column_if_exists("journey_template", "approver_name")
    _drop_column_if_exists("journey_template", "approver_id")
    _drop_column_if_exists("journey_template", "approver_comments")
    _drop_column_if_exists("journey_template", "is_archived")
    _drop_column_if_exists("journey_template", "creator_name")
    _drop_column_if_exists("journey_template", "creator_id")
    _drop_column_if_exists("journey_template", "version")
    _drop_column_if_exists("journey_template", "status")
    _drop_column_if_exists("journey_template", "visibility")
    _drop_column_if_exists("journey_template", "tags")

    # ── 1. journey_template — reverse renames ────────────────────────────────
    _rename_column_if_exists("journey_template", "template_name", "title")
    _rename_column_if_exists("journey_template", "template_description", "template_prompt")
