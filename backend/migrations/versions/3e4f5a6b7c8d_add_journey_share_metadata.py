"""add journey share metadata"""

from alembic import op


revision = "3e4f5a6b7c8d"
down_revision = "1c2d3e4f5a6b"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TABLE journey ADD COLUMN IF NOT EXISTS shared_by VARCHAR(255)")
    op.execute("ALTER TABLE journey ADD COLUMN IF NOT EXISTS shared_at TIMESTAMPTZ")


def downgrade():
    op.execute("ALTER TABLE journey DROP COLUMN IF EXISTS shared_at")
    op.execute("ALTER TABLE journey DROP COLUMN IF EXISTS shared_by")
