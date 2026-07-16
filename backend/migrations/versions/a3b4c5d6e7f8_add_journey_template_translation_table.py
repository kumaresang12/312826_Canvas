"""add journey_template_translation table

Revision ID: a3b4c5d6e7f8
Revises: fa1b2c3d4e5f
Create Date: 2026-07-16

"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "a3b4c5d6e7f8"
down_revision = "fa1b2c3d4e5f"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "journey_template_translation",
        sa.Column("id", sa.UUID(), nullable=False, server_default=sa.text("gen_random_uuid()")),
        sa.Column("template_id", sa.UUID(), nullable=False),
        sa.Column("locale", sa.String(length=10), nullable=False),
        sa.Column("template_name", sa.Text(), nullable=True),
        sa.Column("template_description", sa.Text(), nullable=True),
        sa.Column(
            "tags",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.TIMESTAMP(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.ForeignKeyConstraint(
            ["template_id"],
            ["journey_template.template_id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("template_id", "locale", name="uq_jtt_template_locale"),
    )

    # Fast lookup: given a template_id + locale, fetch the row instantly
    op.create_index(
        "ix_jtt_template_locale",
        "journey_template_translation",
        ["template_id", "locale"],
    )

    # Trigram GIN index on translated description — enables indexed ILIKE search
    # Requires pg_trgm extension (already present on PostgreSQL 12+)
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute(
        """
        CREATE INDEX ix_jtt_description_trgm
        ON journey_template_translation
        USING gin (template_description gin_trgm_ops)
        """
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_jtt_description_trgm")
    op.drop_index("ix_jtt_template_locale", table_name="journey_template_translation")
    op.drop_table("journey_template_translation")
