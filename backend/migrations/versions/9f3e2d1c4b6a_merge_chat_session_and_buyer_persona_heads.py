"""merge heads: e286adc66a97 and c9d8e7f6a5b4

Revision ID: 9f3e2d1c4b6a
Revises: e286adc66a97, c9d8e7f6a5b4
Create Date: 2026-04-22 18:00:00.000000
"""

from typing import Sequence, Union

revision: str = "9f3e2d1c4b6a"
down_revision: Union[str, Sequence[str], None] = ("e286adc66a97", "c9d8e7f6a5b4")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
