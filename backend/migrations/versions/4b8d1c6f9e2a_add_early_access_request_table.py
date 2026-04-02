"""add early_access_request table

Revision ID: 4b8d1c6f9e2a
Revises: 3a7f1c2e8b94
Create Date: 2026-04-02 00:00:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "4b8d1c6f9e2a"
down_revision: Union[str, Sequence[str], None] = "3a7f1c2e8b94"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "early_access_request",
        sa.Column("request_id", sa.UUID(), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("business_and_regions", sa.Text(), nullable=False),
        sa.Column("markets_and_industry_details", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("request_id"),
        schema="public",
    )


def downgrade() -> None:
    op.drop_table("early_access_request", schema="public")
