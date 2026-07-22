"""add static_prompt_template table

Revision ID: b5c6d7e8f9a0
Revises: a3b4c5d6e7f8
Create Date: 2026-07-20 00:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
import sqlmodel.sql.sqltypes
from sqlalchemy.dialects import postgresql

revision: str = "b5c6d7e8f9a0"
down_revision: Union[str, Sequence[str], None] = "a3b4c5d6e7f8"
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

def downgrade() -> None:
    op.drop_table("static_prompt_template")
 