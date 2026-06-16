"""rename title->template_name, template_prompt->template_description; add new columns to journey_template

Revision ID: c1d2e3f4a5b6
Revises: 5aa4b6faf53f
Create Date: 2026-06-15 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c1d2e3f4a5b6"
down_revision: Union[str, Sequence[str], None] = "5aa4b6faf53f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _rename_column_if_exists(table: str, old_name: str, new_name: str) -> None:
    """Rename a column only when the old name still exists and the new name does not."""
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{old_name}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{new_name}'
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
                WHERE table_schema = current_schema() AND table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
        """)
    )


def _drop_column_if_exists(table: str, column: str) -> None:
    op.execute(sa.text(f"ALTER TABLE {table} DROP COLUMN IF EXISTS {column}"))


def upgrade() -> None:
    # ── Renames (existing columns, not new ones) ────────────────────────────
    _rename_column_if_exists("journey_template", "title", "template_name")
    _rename_column_if_exists("journey_template", "template_prompt", "template_description")

    # ── Genuinely new columns ───────────────────────────────────────────────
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


def downgrade() -> None:
    # ── Drop new columns ────────────────────────────────────────────────────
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

    # ── Reverse renames ─────────────────────────────────────────────────────
    _rename_column_if_exists("journey_template", "template_name", "title")
    _rename_column_if_exists("journey_template", "template_description", "template_prompt")
