"""Add tenant_id to user table and backfill"""

from alembic import op

# revision identifiers, used by Alembic.
revision = 'f5e9a2c1d3b7'
down_revision = '2625916557e4'
branch_labels = None
depends_on = None

def upgrade() -> None:
    # Add tenant_id column if it doesn't exist
    op.execute("""
        ALTER TABLE "user"
        ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(255)
    """)

    # Backfill existing users
    op.execute("""
        UPDATE "user"
        SET tenant_id = 'riai-sec'
        WHERE tenant_id IS NULL
    """)

    # Make tenant_id NOT NULL
    op.execute("""
        ALTER TABLE "user"
        ALTER COLUMN tenant_id SET NOT NULL
    """)

    # Add an index for tenant_id to improve queries
    op.execute("""
        CREATE INDEX IF NOT EXISTS ix_user_tenant_id
        ON "user" (tenant_id)
    """)

def downgrade() -> None:
    # Remove the index
    op.execute("""
        DROP INDEX IF EXISTS ix_user_tenant_id
    """)

    # Remove the tenant_id column
    op.execute("""
        ALTER TABLE "user"
        DROP COLUMN IF EXISTS tenant_id
    """)