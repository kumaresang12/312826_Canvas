"""merge creator-comments and agent-config heads

Revision ID: c3d4e5f6a7b8
Revises: a2b3c4d5e6f7, b2c3d4e5f6a7
Create Date: 2026-07-06 00:00:00.000000

"""

from typing import Sequence, Union


revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, Sequence[str], None] = ("a2b3c4d5e6f7", "b2c3d4e5f6a7")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
