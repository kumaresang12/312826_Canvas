"""merge external_configs_columns and add_chat_history_context_tracking heads

Revision ID: d4e5f6a7b8c9
Revises: 1a96fd9ff8fa, 3b8c9a2f5d1e
Create Date: 2025-01-01 00:00:00.000000

"""
from typing import Sequence, Union

# revision identifiers, used by Alembic.
revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = ("1a96fd9ff8fa", "3b8c9a2f5d1e")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
