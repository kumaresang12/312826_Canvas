"""add project scope/client/model fields

Revision ID: 8a9c1e2b3f4d
Revises: 503b79054b12
Create Date: 2026-02-26 10:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = "8a9c1e2b3f4d"
down_revision: Union[str, Sequence[str], None] = "503b79054b12"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("project", sa.Column("services_in_scope", sa.String(), nullable=True))
    op.add_column("project", sa.Column("client", sa.String(), nullable=True))
    op.add_column("project", sa.Column("industry", sa.String(), nullable=True))
    op.add_column("project", sa.Column("team_members", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column("project", sa.Column("models", sa.String(), nullable=True))
    op.add_column("project", sa.Column("agent_selection_policy", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("project", "agent_selection_policy")
    op.drop_column("project", "models")
    op.drop_column("project", "team_members")
    op.drop_column("project", "industry")
    op.drop_column("project", "client")
    op.drop_column("project", "services_in_scope")
