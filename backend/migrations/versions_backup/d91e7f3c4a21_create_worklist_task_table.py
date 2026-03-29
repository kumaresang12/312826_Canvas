"""create worklist task table

Revision ID: d91e7f3c4a21
Revises: c7e4f1a2b8d0
Create Date: 2026-03-23 18:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "d91e7f3c4a21"
down_revision: Union[str, Sequence[str], None] = "c7e4f1a2b8d0"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(sa.text("""
        CREATE TABLE IF NOT EXISTS worklist_task (
            task_id UUID NOT NULL,
            tenant_id VARCHAR(255) NOT NULL,
            assignee_user_id VARCHAR(255) NOT NULL,
            project_id UUID,
            journey_id UUID,
            step_id VARCHAR(255),
            project_name VARCHAR(255),
            client_name VARCHAR(255),
            step_name VARCHAR(255),
            task_type VARCHAR(32) NOT NULL DEFAULT 'Review',
            status VARCHAR(32) NOT NULL DEFAULT 'pending',
            due_date TIMESTAMP WITH TIME ZONE,
            assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            completed_at TIMESTAMP WITH TIME ZONE,
            is_valid BOOLEAN NOT NULL DEFAULT TRUE,
            is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
            deleted_at TIMESTAMP WITH TIME ZONE,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            PRIMARY KEY (task_id),
            CONSTRAINT ck_worklist_task_type CHECK (task_type IN ('Review', 'Approve', 'Provide Input')),
            CONSTRAINT ck_worklist_status CHECK (status IN ('pending', 'in_progress', 'completed'))
        )
    """))

    # Add FK constraints conditionally — referenced tables may not exist yet
    # (init_db / create_all may not have run)
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_worklist_task_user')
            THEN
                ALTER TABLE worklist_task
                    ADD CONSTRAINT fk_worklist_task_user
                    FOREIGN KEY (tenant_id, assignee_user_id) REFERENCES "user" (tenant_id, user_id);
            END IF;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'journey')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_worklist_task_journey')
            THEN
                ALTER TABLE worklist_task
                    ADD CONSTRAINT fk_worklist_task_journey
                    FOREIGN KEY (journey_id) REFERENCES journey (journey_id) ON DELETE SET NULL;
            END IF;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_worklist_task_project')
            THEN
                ALTER TABLE worklist_task
                    ADD CONSTRAINT fk_worklist_task_project
                    FOREIGN KEY (project_id) REFERENCES project (project_id) ON DELETE SET NULL;
            END IF;
        END$$;
    """))
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tenant')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_worklist_task_tenant')
            THEN
                ALTER TABLE worklist_task
                    ADD CONSTRAINT fk_worklist_task_tenant
                    FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id);
            END IF;
        END$$;
    """))

    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'worklist_task') THEN
                CREATE INDEX IF NOT EXISTS ix_worklist_task_tenant_id
                    ON worklist_task (tenant_id);
                CREATE INDEX IF NOT EXISTS ix_worklist_task_assignee_user_id
                    ON worklist_task (assignee_user_id);
                CREATE INDEX IF NOT EXISTS ix_worklist_scope_status_assigned
                    ON worklist_task (tenant_id, assignee_user_id, status, assigned_at);
                CREATE INDEX IF NOT EXISTS ix_worklist_project_filter
                    ON worklist_task (tenant_id, project_id, status, assigned_at);
                CREATE INDEX IF NOT EXISTS ix_worklist_task_type_filter
                    ON worklist_task (tenant_id, task_type, status, assigned_at);
                CREATE INDEX IF NOT EXISTS ix_worklist_client_name
                    ON worklist_task (tenant_id, client_name);
            END IF;
        END$$;
    """))


def downgrade() -> None:
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_client_name"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_task_type_filter"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_project_filter"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_scope_status_assigned"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_task_assignee_user_id"))
    op.execute(sa.text("DROP INDEX IF EXISTS ix_worklist_task_tenant_id"))
    op.execute(sa.text("DROP TABLE IF EXISTS worklist_task"))
