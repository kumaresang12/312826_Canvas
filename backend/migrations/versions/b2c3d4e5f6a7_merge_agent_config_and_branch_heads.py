"""merge agent config and branch heads

Merges:
  - a0b1c2d3e4f5 (merge dev and branch heads) [existing branch head]
  - 96c0fea2b828 (add agent config columns for new agent builder changes) [from dev]

Revision ID: b2c3d4e5f6a7
Revises: a0b1c2d3e4f5, 96c0fea2b828
Create Date: 2026-07-06 10:45:00.000000

"""

from typing import Sequence, Union

revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = ("a0b1c2d3e4f5", "96c0fea2b828")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
