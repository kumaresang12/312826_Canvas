"""add static_prompt_template table

Revision ID: b5c6d7e8f9a0
Revises: 9d0e1f2a3b4c
Create Date: 2026-07-20 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes
from sqlalchemy.dialects import postgresql

revision: str = "b5c6d7e8f9a0"
down_revision: Union[str, Sequence[str], None] = "9d0e1f2a3b4c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "static_prompt_template",
        sa.Column("prompt_template_id", sa.Uuid(), nullable=False),
        sa.Column("prompt_key", sa.Text(), nullable=False),
        sa.Column("template_title", sa.Text(), nullable=False),
        sa.Column("template_description", sa.Text(), nullable=True),
        sa.Column("template_prompt", sa.Text(), nullable=False),
        sa.Column(
            "mode",
            sqlmodel.sql.sqltypes.AutoString(length=20),
            server_default=sa.text("'ask'"),
            nullable=False,
        ),
        sa.Column(
            "role",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "buyer_persona",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "industry",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "language",
            sqlmodel.sql.sqltypes.AutoString(length=16),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("prompt_template_id"),
        sa.UniqueConstraint("prompt_key", "language", name="uq_static_prompt_key_language"),
    )

    op.create_index(
        "ix_static_prompt_template_language",
        "static_prompt_template",
        ["language"],
    )
    op.create_index(
        "ix_static_prompt_template_mode",
        "static_prompt_template",
        ["mode"],
    )
    op.create_index(
        "ix_static_prompt_template_updated_at",
        "static_prompt_template",
        ["updated_at"],
    )
    op.create_index(
        "ix_static_prompt_template_role_gin",
        "static_prompt_template",
        ["role"],
        postgresql_using="gin",
    )
    op.create_index(
        "ix_static_prompt_template_industry_gin",
        "static_prompt_template",
        ["industry"],
        postgresql_using="gin",
    )
    op.create_index(
        "ix_static_prompt_template_buyer_persona_gin",
        "static_prompt_template",
        ["buyer_persona"],
        postgresql_using="gin",
    )

    # Drop approach-1 tables (created by 9d0e1f2a3b4c) — replaced by static_prompt_template.
    # prompt_translations has a FK to prompts, so it must be dropped first.
    op.drop_table("prompt_translations")
    op.drop_table("prompts")


def downgrade() -> None:
    op.drop_table("static_prompt_template")

    # Restore approach-1 tables so 9d0e1f2a3b4c downgrade can run cleanly.
    op.create_table(
        "prompts",
        sa.Column("prompt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("prompt_key", sa.String(length=255), nullable=False),
        sa.Column("mode", sa.String(length=20), nullable=False, server_default="ask"),
        sa.Column("role", postgresql.JSONB(), nullable=True),
        sa.Column("buyer_persona", postgresql.JSONB(), nullable=True),
        sa.Column("industry", postgresql.JSONB(), nullable=True),
        sa.Column("tags", postgresql.JSONB(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("prompt_id"),
        sa.UniqueConstraint("prompt_key", name="uq_prompts_prompt_key"),
    )
    op.create_table(
        "prompt_translations",
        sa.Column("prompt_translation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("prompt_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("locale", sa.String(length=10), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("role", postgresql.JSONB(), nullable=True),
        sa.Column("buyer_persona", postgresql.JSONB(), nullable=True),
        sa.Column("industry", postgresql.JSONB(), nullable=True),
        sa.Column("tags", postgresql.JSONB(), nullable=True),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["prompt_id"], ["prompts.prompt_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("prompt_translation_id"),
        sa.UniqueConstraint("prompt_id", "locale", name="uq_prompt_translation_prompt_locale"),
    )
