"""merge journey_collaborator and template_type heads

Revision ID: b2d4f6a8c0e1
Revises: a3c5e7f9b1d2, 46a7c8aab4c9
Create Date: 2026-05-05 00:01:00.000000

"""

from typing import Sequence, Union


revision: str = "b2d4f6a8c0e1"
down_revision: Union[str, Sequence[str], None] = ("a3c5e7f9b1d2", "46a7c8aab4c9")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
