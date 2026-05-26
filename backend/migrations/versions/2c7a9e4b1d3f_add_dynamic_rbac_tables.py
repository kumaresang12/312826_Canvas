"""placeholder for reverted dynamic RBAC migration

Revision ID: 2c7a9e4b1d3f
Revises: f8aba64586de
Create Date: 2026-05-13 00:00:00.000000

"""

from typing import Sequence, Union


revision: str = "2c7a9e4b1d3f"
down_revision: Union[str, Sequence[str], None] = "f8aba64586de"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """No-op.

    This revision ID is intentionally preserved after reverting the RBAC feature
    so downstream migrations can resolve historical ancestry in all environments.
    """


def downgrade() -> None:
    """No-op placeholder downgrade."""
