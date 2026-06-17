"""merge cannes-demo heads with ump-dev migrations

Revision ID: a0b1c2d3e4f5
Revises: f1a2b3c4d5e6, 5aa4b6faf53f, f8ff3c28ceb4
Create Date: 2026-06-17 00:00:00.000000

"""

from typing import Sequence, Union

revision: str = "a0b1c2d3e4f5"
down_revision: Union[str, Sequence[str], None] = ("f1a2b3c4d5e6", "5aa4b6faf53f", "f8ff3c28ceb4")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
