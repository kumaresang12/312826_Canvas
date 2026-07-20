"""add prompts and prompt_translations tables

Revision ID: 9d0e1f2a3b4c
Revises: a3b4c5d6e7f8
Create Date: 2026-07-20 00:00:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
import sqlmodel.sql.sqltypes
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision: str = "9d0e1f2a3b4c"
down_revision: Union[str, Sequence[str], None] = "a3b4c5d6e7f8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "prompts",
        sa.Column("prompt_id", UUID(as_uuid=True), nullable=False),
        sa.Column("prompt_key", sa.String(length=255), nullable=False),
        sa.Column("mode", sa.String(length=20), nullable=False, server_default="ask"),
        sa.Column("role", JSONB(), nullable=True),
        sa.Column("buyer_persona", JSONB(), nullable=True),
        sa.Column("industry", JSONB(), nullable=True),
        sa.Column("tags", JSONB(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("prompt_id"),
        sa.UniqueConstraint("prompt_key", name="uq_prompts_prompt_key"),
    )
    op.create_index("ix_prompts_prompt_key", "prompts", ["prompt_key"], unique=True)
    op.create_index("ix_prompts_role_gin", "prompts", ["role"], postgresql_using="gin")
    op.create_index("ix_prompts_industry_gin", "prompts", ["industry"], postgresql_using="gin")
    op.create_index("ix_prompts_tags_gin", "prompts", ["tags"], postgresql_using="gin")
    op.create_index("ix_prompts_buyer_persona_gin", "prompts", ["buyer_persona"], postgresql_using="gin")

    op.create_table(
        "prompt_translations",
        sa.Column("prompt_translation_id", UUID(as_uuid=True), nullable=False),
        sa.Column("prompt_id", UUID(as_uuid=True), nullable=False),
        sa.Column("locale", sa.String(length=10), nullable=False),
        sa.Column("title", sqlmodel.sql.sqltypes.AutoString(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("role", JSONB(), nullable=True),
        sa.Column("buyer_persona", JSONB(), nullable=True),
        sa.Column("industry", JSONB(), nullable=True),
        sa.Column("tags", JSONB(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["prompt_id"], ["prompts.prompt_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("prompt_translation_id"),
        sa.UniqueConstraint("prompt_id", "locale", name="uq_prompt_translation_prompt_locale"),
    )
    op.create_index(
        "ix_prompt_translations_prompt_locale",
        "prompt_translations",
        ["prompt_id", "locale"],
        unique=True,
    )
    op.create_index("ix_prompt_translations_role_gin", "prompt_translations", ["role"], postgresql_using="gin")
    op.create_index("ix_prompt_translations_industry_gin", "prompt_translations", ["industry"], postgresql_using="gin")
    op.create_index("ix_prompt_translations_tags_gin", "prompt_translations", ["tags"], postgresql_using="gin")
    op.create_index("ix_prompt_translations_buyer_persona_gin", "prompt_translations", ["buyer_persona"], postgresql_using="gin")


def downgrade() -> None:
    op.drop_table("prompt_translations")
    op.drop_table("prompts")
