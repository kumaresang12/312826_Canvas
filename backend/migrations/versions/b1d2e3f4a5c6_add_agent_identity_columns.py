"""add agent identity columns (RIAI-6196)

Adds the Agent Identity System columns to the `agent` table:
public_id, owner_id, team, agent_type, permissions, expires_at,
lifecycle_status, agent_metadata. Back-fills existing rows so they remain valid.

Revision ID: b1d2e3f4a5c6
Revises: 5aa4b6faf53f
Create Date: 2026-06-12 10:30:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b1d2e3f4a5c6"
down_revision: Union[str, Sequence[str], None] = "5aa4b6faf53f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ---------------------------------------------------------------------------
# Idempotent helpers (consistent with 042b59270b16_added_agent_table.py)
# ---------------------------------------------------------------------------


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
    """)
    )


def _add_check_constraint_if_not_exists(table: str, name: str, expr: str) -> None:
    op.execute(
        sa.text(f"""
        DO $$ BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM pg_constraint WHERE conname = '{name}'
            ) THEN
                ALTER TABLE {table} ADD CONSTRAINT {name} CHECK ({expr});
            END IF;
        END$$;
    """)
    )


def _drop_constraint_if_exists(table: str, name: str) -> None:
    op.execute(sa.text(f"ALTER TABLE {table} DROP CONSTRAINT IF EXISTS {name}"))


def _drop_column_if_exists(table: str, column: str) -> None:
    op.execute(sa.text(f"ALTER TABLE {table} DROP COLUMN IF EXISTS {column}"))


def upgrade() -> None:
    # 1. Add identity columns (nullable / defaulted so they are safe on populated tables).
    _add_column_if_not_exists("agent", "public_id", "VARCHAR(40)")
    _add_column_if_not_exists("agent", "owner_id", "VARCHAR(255)")
    _add_column_if_not_exists("agent", "team", "VARCHAR(255)")
    _add_column_if_not_exists("agent", "agent_type", "VARCHAR(100)")
    _add_column_if_not_exists("agent", "permissions", "JSONB NOT NULL DEFAULT '[]'::jsonb")
    _add_column_if_not_exists("agent", "expires_at", "TIMESTAMP WITH TIME ZONE")
    _add_column_if_not_exists(
        "agent", "lifecycle_status", "VARCHAR(50) NOT NULL DEFAULT 'active'"
    )
    _add_column_if_not_exists(
        "agent", "agent_metadata", "JSONB NOT NULL DEFAULT '{}'::jsonb"
    )

    # 2. Back-fill existing rows.
    #    owner_id defaults to the creating user.
    op.execute(sa.text("UPDATE agent SET owner_id = user_id WHERE owner_id IS NULL"))
    #    public_id: deterministic, unique, prefixed id matching ^agt_[0-9A-HJKMNP-TV-Z]{26}$.
    #    md5(agent_id) yields 32 lowercase hex chars; upper+left(26) stays within the
    #    Crockford alphabet (0-9 A-F) used by the app's validation pattern.
    op.execute(
        sa.text(
            "UPDATE agent SET public_id = 'agt_' || upper(left(md5(agent_id::text), 26)) "
            "WHERE public_id IS NULL"
        )
    )

    # 3. Constraints + unique index.
    _add_check_constraint_if_not_exists(
        "agent",
        "agent_lifecycle_status_check",
        "lifecycle_status IN ('active', 'suspended', 'decommissioned')",
    )
    op.execute(
        sa.text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_agent_public_id ON agent (public_id)"
        )
    )


def downgrade() -> None:
    op.execute(sa.text("DROP INDEX IF EXISTS uq_agent_public_id"))
    _drop_constraint_if_exists("agent", "agent_lifecycle_status_check")
    _drop_column_if_exists("agent", "agent_metadata")
    _drop_column_if_exists("agent", "lifecycle_status")
    _drop_column_if_exists("agent", "expires_at")
    _drop_column_if_exists("agent", "permissions")
    _drop_column_if_exists("agent", "agent_type")
    _drop_column_if_exists("agent", "team")
    _drop_column_if_exists("agent", "owner_id")
    _drop_column_if_exists("agent", "public_id")
