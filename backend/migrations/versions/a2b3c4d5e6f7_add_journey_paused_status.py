"""Add execution_paused status to journey table

Revision ID: a2b3c4d5e6f7
Revises: 9a994722e4a8
Create Date: 2026-06-25 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a2b3c4d5e6f7"
down_revision: Union[str, Sequence[str], None] = "9a994722e4a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Expand the status CHECK constraint to include execution_paused
    op.execute(sa.text("ALTER TABLE journey DROP CONSTRAINT IF EXISTS journey_status_check"))
    op.execute(sa.text(
        "ALTER TABLE journey ADD CONSTRAINT journey_status_check "
        "CHECK (status IN ("
        "'DRAFT', 'PUBLISHED', 'ARCHIVED', 'APPROVED', "
        "'execution_started', 'execution_completed', 'execution_failed', "
        "'execution_paused'"
        "))"
    ))


def downgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey DROP CONSTRAINT IF EXISTS journey_status_check"))
    op.execute(sa.text("UPDATE journey SET status = 'execution_started' WHERE status = 'execution_paused'"))
    op.execute(sa.text(
        "ALTER TABLE journey ADD CONSTRAINT journey_status_check "
        "CHECK (status IN ("
        "'DRAFT', 'PUBLISHED', 'ARCHIVED', 'APPROVED', "
        "'execution_started', 'execution_completed', 'execution_failed'"
        "))"
    ))
