"""merge audit and user heads

Revision ID: 7c1f9e4b2a6d
Revises: 0dbefd93031e, f5e9a2c1d3b7
Create Date: 2026-03-28 00:00:00.000000

"""

from typing import Sequence, Union


revision: str = "7c1f9e4b2a6d"
down_revision: Union[str, Sequence[str], None] = ("0dbefd93031e", "f5e9a2c1d3b7")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
