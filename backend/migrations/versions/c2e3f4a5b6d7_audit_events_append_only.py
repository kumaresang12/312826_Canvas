"""make audit_events append-only (RIAI-6196, Phase 5)

Adds Postgres rules so UPDATE/DELETE against `audit_events` are silently ignored,
guaranteeing the agent identity (and product) audit trail is immutable. INSERTs
are unaffected.

Revision ID: c2e3f4a5b6d7
Revises: b1d2e3f4a5c6
Create Date: 2026-06-12 10:45:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c2e3f4a5b6d7"
down_revision: Union[str, Sequence[str], None] = "b1d2e3f4a5c6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # CREATE OR REPLACE RULE is idempotent and safe to re-run.
    op.execute(
        sa.text(
            "CREATE OR REPLACE RULE no_update_audit AS "
            "ON UPDATE TO audit_events DO INSTEAD NOTHING"
        )
    )
    op.execute(
        sa.text(
            "CREATE OR REPLACE RULE no_delete_audit AS "
            "ON DELETE TO audit_events DO INSTEAD NOTHING"
        )
    )


def downgrade() -> None:
    op.execute(sa.text("DROP RULE IF EXISTS no_update_audit ON audit_events"))
    op.execute(sa.text("DROP RULE IF EXISTS no_delete_audit ON audit_events"))
