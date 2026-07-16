"""merge dev and branch heads

Merges:
  - 830177f13049 (add_execution_paused_to_journey_status_check) [from dev]
  - c1d2e3f4a5b6 (journey_template_and_worklist_updates) [from this branch]

Revision ID: a0b1c2d3e4f5
Revises: 830177f13049, c1d2e3f4a5b6
Create Date: 2026-06-29 19:36:56.000000

"""

from typing import Sequence, Union

revision: str = "a0b1c2d3e4f5"
down_revision: Union[str, Sequence[str], None] = ("830177f13049", "c1d2e3f4a5b6")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
