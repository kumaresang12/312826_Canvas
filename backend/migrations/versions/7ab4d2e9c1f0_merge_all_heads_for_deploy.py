"""merge heads: 2c7a9e4b1d3f, 9f3e2d1c4b6a, f1a2b3c4d5e6 and f8aba64586de

Revision ID: 7ab4d2e9c1f0
Revises: 2c7a9e4b1d3f, 9f3e2d1c4b6a, f1a2b3c4d5e6, f8aba64586de
Create Date: 2026-05-19 00:30:00.000000

"""

from typing import Sequence, Union

revision: str = "7ab4d2e9c1f0"
down_revision: Union[str, Sequence[str], None] = (
    "2c7a9e4b1d3f",
    "9f3e2d1c4b6a",
    "f1a2b3c4d5e6",
    "f8aba64586de",
)
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
