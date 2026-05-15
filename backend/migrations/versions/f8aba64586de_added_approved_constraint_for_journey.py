"""added approved constraint for journey

Revision ID: f8aba64586de
Revises: 7c2a5d9e1f0b
Create Date: 2026-05-14 18:32:52.498243

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes


revision: str = "f8aba64586de"
down_revision: Union[str, Sequence[str], None] = "7c2a5d9e1f0b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey DROP CONSTRAINT IF EXISTS journey_status_check"))
    op.execute(sa.text(
        "ALTER TABLE journey ADD CONSTRAINT journey_status_check "
        "CHECK (status IN ("
        "'DRAFT', 'PUBLISHED', 'ARCHIVED', 'APPROVED', "
        "'execution_started', 'execution_completed', 'execution_failed'"
        "))"
    ))


def downgrade() -> None:
    op.execute(sa.text("ALTER TABLE journey DROP CONSTRAINT IF EXISTS journey_status_check"))
    op.execute(sa.text("UPDATE journey SET status = 'DRAFT' WHERE status = 'APPROVED'"))
    op.execute(sa.text(
        "ALTER TABLE journey ADD CONSTRAINT journey_status_check "
        "CHECK (status IN ("
        "'DRAFT', 'PUBLISHED', 'ARCHIVED', "
        "'execution_started', 'execution_completed', 'execution_failed'"
        "))"
    ))
