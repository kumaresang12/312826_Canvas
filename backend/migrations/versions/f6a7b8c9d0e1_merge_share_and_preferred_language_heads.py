"""merge share journey and preferred language migration heads

Revision ID: f6a7b8c9d0e1
Revises: 3e4f5a6b7c8d, 53b3860f54c4
"""

from typing import Sequence, Union


revision: str = "f6a7b8c9d0e1"
down_revision: Union[str, Sequence[str], None] = (
    "3e4f5a6b7c8d",
    "53b3860f54c4",
)
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Merge revision branches; schema changes occur in parent revisions."""


def downgrade() -> None:
    """Split revision branches; schema changes revert through parent revisions."""
