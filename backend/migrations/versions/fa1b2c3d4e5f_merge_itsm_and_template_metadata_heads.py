"""merge itsm and template metadata heads

Revision ID: fa1b2c3d4e5f
Revises: d1e2f3a4b5c6, e5f6a7b8c9d0
Create Date: 2026-07-08 00:00:00.000000

"""

from typing import Sequence, Union


revision: str = "fa1b2c3d4e5f"
down_revision: Union[str, Sequence[str], None] = ("d1e2f3a4b5c6", "e5f6a7b8c9d0")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
