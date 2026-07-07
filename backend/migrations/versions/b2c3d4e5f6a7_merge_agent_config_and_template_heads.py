"""merge agent config and template branch heads

Merges:
  - 96c0fea2b828 (add_agent_config_columns_for_new_agent_builder) [from feat/RIAI-0000-AgentCreation-New01-alembic]
  - a0b1c2d3e4f5 (merge_dev_and_branch_heads) [from feat/RIAI-75-template-screens]

Revision ID: b2c3d4e5f6a7
Revises: 96c0fea2b828, a0b1c2d3e4f5
Create Date: 2026-07-06 00:00:00.000000

"""

from typing import Sequence, Union

revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = ("96c0fea2b828", "a0b1c2d3e4f5")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
