"""Create user table

Revision ID: f5e9a2c1d3b7
Revises: 2625916557e4
Create Date: 2026-03-27 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f5e9a2c1d3b7"
down_revision: Union[str, Sequence[str], None] = "2625916557e4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create user table with user information from JWT token payload."""
    op.execute(sa.text("""
        CREATE TABLE IF NOT EXISTS "user" (
            user_id VARCHAR(255) NOT NULL,
            tenant_id VARCHAR(255) NOT NULL,
            name VARCHAR(255),
            email VARCHAR(255),
            preferred_username VARCHAR(255),
            given_name VARCHAR(255),
            family_name VARCHAR(255),
            roles JSONB NOT NULL DEFAULT '[]'::JSONB,
            email_verified BOOLEAN NOT NULL DEFAULT false,
            region VARCHAR(50),
            display_name VARCHAR(255),
            created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            PRIMARY KEY (tenant_id, user_id),
            UNIQUE (tenant_id, email),
            UNIQUE (tenant_id, preferred_username)
        )
    """))

    # Add FK to tenant conditionally — tenant table may not exist yet
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tenant')
               AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_user_tenant')
            THEN
                ALTER TABLE "user"
                    ADD CONSTRAINT fk_user_tenant
                    FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE;
            END IF;
        END$$;
    """))
    
    # Create indexes for faster lookups
    op.execute(sa.text("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'user') THEN
                CREATE INDEX IF NOT EXISTS ix_user_tenant_id ON "user" (tenant_id);
            END IF;
        END$$;
    """))


def downgrade() -> None:
    """Drop user table and associated indexes."""
    op.execute(sa.text("""
        DROP INDEX IF EXISTS ix_user_tenant_id
    """))
    
    op.execute(sa.text("""
        DROP TABLE IF EXISTS "user"
    """))
