# """create worklist task table

# Revision ID: d91e7f3c4a21
# Revises: c7e4f1a2b8d0
# Create Date: 2026-03-23 18:45:00.000000

# """
# from typing import Sequence, Union

# from alembic import op
# import sqlalchemy as sa
# from sqlalchemy.dialects import postgresql


# # revision identifiers, used by Alembic.
# revision: str = "d91e7f3c4a21"
# down_revision: Union[str, Sequence[str], None] = "c7e4f1a2b8d0"
# branch_labels: Union[str, Sequence[str], None] = None
# depends_on: Union[str, Sequence[str], None] = None


# def upgrade() -> None:
#     op.create_table(
#         "worklist_task",
#         sa.Column("task_id", postgresql.UUID(as_uuid=True), nullable=False),
#         sa.Column("tenant_id", sa.String(length=255), nullable=False),
#         sa.Column("assignee_user_id", sa.String(length=255), nullable=False),
#         sa.Column("project_id", postgresql.UUID(as_uuid=True), nullable=True),
#         sa.Column("journey_id", postgresql.UUID(as_uuid=True), nullable=True),
#         sa.Column("step_id", sa.String(length=255), nullable=True),
#         sa.Column("project_name", sa.String(length=255), nullable=True),
#         sa.Column("client_name", sa.String(length=255), nullable=True),
#         sa.Column("step_name", sa.String(length=255), nullable=True),
#         sa.Column("task_type", sa.String(length=32), nullable=False),
#         sa.Column("status", sa.String(length=32), nullable=False, server_default=sa.text("'pending'")),
#         sa.Column("due_date", sa.TIMESTAMP(timezone=True), nullable=True),
#         sa.Column("assigned_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
#         sa.Column("completed_at", sa.TIMESTAMP(timezone=True), nullable=True),
#         sa.Column("is_valid", sa.Boolean(), nullable=False, server_default=sa.text("true")),
#         sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.text("false")),
#         sa.Column("deleted_at", sa.TIMESTAMP(timezone=True), nullable=True),
#         sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
#         sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
#         sa.CheckConstraint(
#             "task_type IN ('Review', 'Approve', 'Provide Input')",
#             name="ck_worklist_task_type",
#         ),
#         sa.CheckConstraint(
#             "status IN ('pending', 'in_progress', 'completed')",
#             name="ck_worklist_status",
#         ),
#         sa.ForeignKeyConstraint(["assignee_user_id"], ["user.user_id"]),
#         sa.ForeignKeyConstraint(["journey_id"], ["journey.journey_id"], ondelete="SET NULL"),
#         sa.ForeignKeyConstraint(["project_id"], ["project.project_id"], ondelete="SET NULL"),
#         sa.ForeignKeyConstraint(["tenant_id"], ["tenant.tenant_id"]),
#         sa.PrimaryKeyConstraint("task_id"),
#     )

#     op.create_index("ix_worklist_task_tenant_id", "worklist_task", ["tenant_id"], unique=False)
#     op.create_index("ix_worklist_task_assignee_user_id", "worklist_task", ["assignee_user_id"], unique=False)
#     op.create_index(
#         "ix_worklist_scope_status_assigned",
#         "worklist_task",
#         ["tenant_id", "assignee_user_id", "status", "assigned_at"],
#         unique=False,
#     )
#     op.create_index(
#         "ix_worklist_project_filter",
#         "worklist_task",
#         ["tenant_id", "project_id", "status", "assigned_at"],
#         unique=False,
#     )
#     op.create_index(
#         "ix_worklist_task_type_filter",
#         "worklist_task",
#         ["tenant_id", "task_type", "status", "assigned_at"],
#         unique=False,
#     )
#     op.create_index(
#         "ix_worklist_client_name",
#         "worklist_task",
#         ["tenant_id", "client_name"],
#         unique=False,
#     )


# def downgrade() -> None:
#     op.drop_index("ix_worklist_client_name", table_name="worklist_task")
#     op.drop_index("ix_worklist_task_type_filter", table_name="worklist_task")
#     op.drop_index("ix_worklist_project_filter", table_name="worklist_task")
#     op.drop_index("ix_worklist_scope_status_assigned", table_name="worklist_task")
#     op.drop_index("ix_worklist_task_assignee_user_id", table_name="worklist_task")
#     op.drop_index("ix_worklist_task_tenant_id", table_name="worklist_task")
#     op.drop_table("worklist_task")
