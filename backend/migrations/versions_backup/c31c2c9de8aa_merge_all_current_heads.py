"""merge all current heads for prod stability

Revision ID: c31c2c9de8aa
Revises: 4f2c8d1a9b6e, 7c1f9e4b2a6d, ff_fix_composite_user_fks
Create Date: 2026-03-28 00:00:00.000000

This is an empty merge revision that consolidates all active heads into a
single deterministic head so `alembic upgrade head` works in production.
"""

from typing import Sequence, Union


revision: str = "c31c2c9de8aa"
down_revision: Union[str, Sequence[str], None] = ("4f2c8d1a9b6e", "7c1f9e4b2a6d", "ff_fix_composite_user_fks")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
