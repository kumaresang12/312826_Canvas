"""add_execution_paused_to_journey_status_check

Revision ID: 830177f13049
Revises: 9a994722e4a8
Create Date: 2026-06-26 20:48:45.887351

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


revision: str = "830177f13049"
down_revision: Union[str, Sequence[str], None] = "9a994722e4a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# ---------------------------------------------------------------------------
# Idempotent helpers — use these instead of raw op.add_column / op.drop_column
# so migrations are safe to re-run and work regardless of whether init_db
# (create_all) has already created the schema.
# ---------------------------------------------------------------------------

def upgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey DROP CONSTRAINT IF EXISTS journey_status_check"))
    op.execute(sa.text(
        "ALTER TABLE journey ADD CONSTRAINT journey_status_check "
        "CHECK (status IN ("
        "'DRAFT', 'PUBLISHED', 'ARCHIVED', 'APPROVED', "
        "'execution_started', 'execution_paused', 'execution_completed', 'execution_failed'"
        "))"
    ))


def downgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey DROP CONSTRAINT IF EXISTS journey_status_check"))
    op.execute(sa.text(
        "ALTER TABLE journey ADD CONSTRAINT journey_status_check "
        "CHECK (status IN ("
        "'DRAFT', 'PUBLISHED', 'ARCHIVED', 'APPROVED', "
        "'execution_started', 'execution_completed', 'execution_failed'"
        "))"
    ))
