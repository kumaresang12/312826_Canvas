"""add source journey version provenance to journey templates

Revision ID: 1c2d3e4f5a6b
Revises: 0b997933d735
Create Date: 2026-07-27 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "1c2d3e4f5a6b"
down_revision: Union[str, Sequence[str], None] = "0b997933d735"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "journey_template",
        sa.Column("source_journey_version_id", sa.UUID(), nullable=True),
    )
    op.create_foreign_key(
        "fk_journey_template_source_journey_version_id",
        "journey_template",
        "journey_version",
        ["source_journey_version_id"],
        ["journey_version_id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_journey_template_source_journey_version_id",
        "journey_template",
        type_="foreignkey",
    )
    op.drop_column("journey_template", "source_journey_version_id")
