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
    op.add_column("project", sa.Column("attachments", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column("project", sa.Column("status", sa.String(), nullable=True))
    op.add_column("project", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("project", sa.Column("purpose", sa.Text(), nullable=True))
    op.add_column("project", sa.Column("classification", sa.String(), nullable=True))
    op.add_column(
        "project",
        sa.Column("project_start_date", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "project",
        sa.Column("project_end_date", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("project", sa.Column("user_id", sa.String(), nullable=True))
    op.add_column(
        "project",
        sa.Column("chat_session_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_unique_constraint(
        "uq_project_title_per_tenant",
        "project",
        ["tenant_id", "title"],
    )
    op.create_foreign_key(
        "fk_project_user_id",
        "project",
        "user",
        ["user_id"],
        ["user_id"],
    )
    op.create_foreign_key(
        "fk_project_chat_session_id",
        "project",
        "chat_session",
        ["chat_session_id"],
        ["chat_id"],
        ondelete="SET NULL",
    )
    op.execute("UPDATE project SET status = 'Draft' WHERE status IS NULL")
    op.alter_column(
        "project",
        "status",
        existing_type=sa.String(),
        nullable=False,
        server_default=sa.text("'Draft'"),
    )


def downgrade() -> None:
    op.alter_column(
        "project",
        "status",
        existing_type=sa.String(),
        nullable=True,
        server_default=None,
    )
    op.drop_constraint("fk_project_chat_session_id", "project", type_="foreignkey")
    op.drop_constraint("fk_project_user_id", "project", type_="foreignkey")
    op.drop_constraint("uq_project_title_per_tenant", "project", type_="unique")
    op.drop_column("project", "chat_session_id")
    op.drop_column("project", "user_id")
    op.drop_column("project", "project_end_date")
    op.drop_column("project", "project_start_date")
    op.drop_column("project", "classification")
    op.drop_column("project", "purpose")
    op.drop_column("project", "description")
    op.drop_column("project", "status")
    op.drop_column("project", "attachments")
    op.drop_column("project", "agent_selection_policy")
    op.drop_column("project", "models")
    op.drop_column("project", "team_members")
    op.drop_column("project", "industry")
    op.drop_column("project", "client")
    op.drop_column("project", "services_in_scope")
