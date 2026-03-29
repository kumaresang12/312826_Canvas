"""Merge migration to unify two heads

Revision ID: merge_0dbef_f5e9
Revises: 0dbefd93031e, f5e9a2c1d3b7
Create Date: 2026-03-27

This is an empty merge migration whose sole purpose is to combine
the two divergent heads into a single head so Alembic can run upgrades.
"""
from typing import Sequence, Union

from alembic import op


revision: str = "merge_0dbef_f5e9"
down_revision: Union[str, Sequence[str], None] = ("0dbefd93031e", "f5e9a2c1d3b7")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """No schema changes; this is a merge revision."""
    pass


def downgrade() -> None:
    """Downgrade not supported for merge-only revision."""
    pass
