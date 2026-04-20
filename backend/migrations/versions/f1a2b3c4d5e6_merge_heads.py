"""merge heads: b7c9d1e2f3a4 and 6630120347ce

Revision ID: f1a2b3c4d5e6
Revises: b7c9d1e2f3a4, 6630120347ce
Create Date: 2026-04-18 00:00:00.000000

"""
from typing import Sequence, Union

revision: str = "f1a2b3c4d5e6"
down_revision: Union[str, Sequence[str], None] = ("b7c9d1e2f3a4", "6630120347ce")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
