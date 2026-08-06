"""merge_heads

Revision ID: afa5bfd351fc
Revises: 3e4f5a6b7c8d, 53b3860f54c4
Create Date: 2026-08-06 12:26:17.794798

"""
from typing import Sequence, Union

revision: str = 'afa5bfd351fc'
down_revision: Union[str, Sequence[str], None] = ('3e4f5a6b7c8d', '53b3860f54c4')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
