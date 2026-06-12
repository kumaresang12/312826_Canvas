"""add agent_credential table (RIAI-6196, Phase 4)

Creates the `agent_credential` table for hashed, revocable agent credentials.
Only the sha256 hash of a credential is stored; the raw key is never persisted.

Revision ID: d3f4a5b6c7e8
Revises: c2e3f4a5b6d7
Create Date: 2026-06-12 11:00:00.000000

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d3f4a5b6c7e8"
down_revision: Union[str, Sequence[str], None] = "c2e3f4a5b6d7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # CREATE TABLE IF NOT EXISTS keeps this idempotent / safe to re-run.
    op.execute(
        sa.text(
            """
            CREATE TABLE IF NOT EXISTS agent_credential (
                cred_id       VARCHAR(40) PRIMARY KEY,
                agent_id      UUID NOT NULL REFERENCES agent(agent_id) ON DELETE CASCADE,
                tenant_id     VARCHAR(255) NOT NULL,
                key_hash      VARCHAR(64) NOT NULL,
                key_prefix    VARCHAR(16),
                status        VARCHAR(20) NOT NULL DEFAULT 'active',
                created_by    VARCHAR(255),
                created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                expires_at    TIMESTAMP WITH TIME ZONE,
                revoked_at    TIMESTAMP WITH TIME ZONE,
                revoke_reason VARCHAR(255),
                CONSTRAINT agent_credential_status_check CHECK (status IN ('active', 'revoked'))
            );
            """
        )
    )
    op.execute(
        sa.text(
            "CREATE INDEX IF NOT EXISTS ix_agent_credential_agent_status "
            "ON agent_credential (agent_id, status)"
        )
    )
    op.execute(
        sa.text(
            "CREATE INDEX IF NOT EXISTS ix_agent_credential_key_hash "
            "ON agent_credential (key_hash)"
        )
    )
    op.execute(
        sa.text(
            "CREATE INDEX IF NOT EXISTS ix_agent_credential_tenant "
            "ON agent_credential (tenant_id)"
        )
    )


def downgrade() -> None:
    op.execute(sa.text("DROP TABLE IF EXISTS agent_credential"))
