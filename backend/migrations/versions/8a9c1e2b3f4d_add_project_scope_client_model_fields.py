"""add project scope/client/model fields

Revision ID: 8a9c1e2b3f4d
Revises: 503b79054b12
Create Date: 2026-02-26 10:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "8a9c1e2b3f4d"
down_revision: Union[str, Sequence[str], None] = "503b79054b12"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_column_if_not_exists(table: str, column: str, definition: str) -> None:
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = '{table}' AND column_name = '{column}'
            ) THEN
                ALTER TABLE {table} ADD COLUMN {column} {definition};
            END IF;
        END$$;
        
    """))

def _create_constraint_if_not_exists(table: str, constraint_name: str, ddl: str) -> None:
    op.execute(sa.text(f"""
        DO $$ BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_name = '{table}'
            ) AND NOT EXISTS (
                SELECT 1 FROM information_schema.table_constraints
                WHERE constraint_name = '{constraint_name}'
            ) THEN
                {ddl};
            END IF;
        END$$;
    """))


def upgrade() -> None:
    _add_column_if_not_exists("project", "services_in_scope", "VARCHAR")
    _add_column_if_not_exists("project", "client", "VARCHAR")
    _add_column_if_not_exists("project", "industry", "VARCHAR")
    _add_column_if_not_exists("project", "team_members", "JSONB")
    _add_column_if_not_exists("project", "models", "VARCHAR")
    _add_column_if_not_exists("project", "agent_selection_policy", "VARCHAR")
    _add_column_if_not_exists("project", "attachments", "JSONB")
    _add_column_if_not_exists("project", "status", "VARCHAR")
    _add_column_if_not_exists("project", "description", "TEXT")
    _add_column_if_not_exists("project", "purpose", "TEXT")
    _add_column_if_not_exists("project", "classification", "VARCHAR")
    _add_column_if_not_exists(
        "project", "project_start_date", "TIMESTAMP WITH TIME ZONE"
    )
    _add_column_if_not_exists(
        "project", "project_end_date", "TIMESTAMP WITH TIME ZONE"
    )
    _add_column_if_not_exists("project", "user_id", "VARCHAR")
    _add_column_if_not_exists("project", "chat_session_id", "UUID")

    _create_constraint_if_not_exists(
        "project",
        "uq_project_title_per_tenant",
        "ALTER TABLE project ADD CONSTRAINT uq_project_title_per_tenant "
        "UNIQUE (tenant_id, title)",
    )
    _create_constraint_if_not_exists(
        "project",
        "fk_project_user_id",
        'ALTER TABLE project ADD CONSTRAINT fk_project_user_id '
        'FOREIGN KEY (tenant_id, user_id) REFERENCES "user" (tenant_id, user_id)',
    )
    _create_constraint_if_not_exists(
        "project",
        "fk_project_chat_session_id",
        "ALTER TABLE project ADD CONSTRAINT fk_project_chat_session_id "
        "FOREIGN KEY (chat_session_id) REFERENCES chat_session (chat_id) "
        "ON DELETE SET NULL",
    )

    op.execute(sa.text("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM information_schema.tables
                WHERE table_schema = 'public'
                AND table_name = 'project'
            ) THEN
                UPDATE public.project
                SET status = 'Draft'
                WHERE status IS NULL;
            END IF;
        END $$;
        """))

    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project') THEN
                ALTER TABLE project ALTER COLUMN status SET NOT NULL;
                ALTER TABLE project ALTER COLUMN status SET DEFAULT 'Draft';
            END IF;
        EXCEPTION WHEN others THEN NULL;
        END$$;
    """))


def downgrade() -> None:
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'project') THEN
                ALTER TABLE project ALTER COLUMN status DROP NOT NULL;
                ALTER TABLE project ALTER COLUMN status DROP DEFAULT;
            END IF;
        END$$;
    """))
    op.execute(sa.text(
        "ALTER TABLE project DROP CONSTRAINT IF EXISTS fk_project_chat_session_id"
    ))
    op.execute(sa.text(
        "ALTER TABLE project DROP CONSTRAINT IF EXISTS fk_project_user_id"
    ))
    op.execute(sa.text(
        "ALTER TABLE project DROP CONSTRAINT IF EXISTS uq_project_title_per_tenant"
    ))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS chat_session_id"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS user_id"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS project_end_date"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS project_start_date"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS classification"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS purpose"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS description"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS status"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS attachments"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS agent_selection_policy"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS models"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS team_members"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS industry"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS client"))
    op.execute(sa.text("ALTER TABLE project DROP COLUMN IF EXISTS services_in_scope"))
