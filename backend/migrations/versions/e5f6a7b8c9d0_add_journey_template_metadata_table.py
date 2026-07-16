"""add journey_template_metadata table

Revision ID: e5f6a7b8c9d0
Revises: c3d4e5f6a7b8
Create Date: 2026-07-07 00:00:00.000000

"""

import json
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "e5f6a7b8c9d0"
down_revision: Union[str, Sequence[str], None] = "c3d4e5f6a7b8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

METADATA_SEED = {
    "ticket_type": [
        "Incident",
        "Service Request",
        "Change Request",
        "Problem",
        "Alert",
    ],
    "tower": [
        "AMS",
        "IMS",
        "Service Desk",
        "EUC",
        "Cross",
    ],
    "sub_type": [
        "password_reset",
        "user_provisioning",
        "batch_job_failure",
        "faq_how_to",
        "disk_space",
        "certificate_renewal",
        "patch_deployment",
        "config_drift",
        "major_incident",
        "change_standard",
        "app_sr",
        "incident_general",
    ],
    "tech_cluster": [
        "SAP",
        "JDE",
        "Oracle",
        "MSSQL",
        ".Net",
        "Java",
        "Salesforce",
        "Network",
        "Unknown",
    ],
    "compliance": [
        "gxp",
        "sox",
        "prc",
        "major_incident",
        "none",
    ],
    "environment": [
        "Production",
        "Non-Production",
    ],
    "support_tier": [
        "Full Support",
        "L2 Support",
        "Triage",
    ],
    "criticality": [
        "Platinum",
        "Gold",
        "Silver",
        "Bronze",
        "Pewter",
    ],
    "geography": [
        "Americas",
        "EMEA",
        "Japan",
        "China",
        "Global",
    ],
    "autonomy_gate": [
        "deterministic",
        "agentic_advisory",
        "agentic_acting",
        "human_led",
    ],
}


def upgrade() -> None:
    op.execute(
        sa.text("""
            CREATE TABLE IF NOT EXISTS journey_template_metadata (
                id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                tag     VARCHAR(255) NOT NULL UNIQUE,
                values  JSONB NOT NULL DEFAULT '[]'::jsonb
            );
        """)
    )

    for key, values in METADATA_SEED.items():
        op.execute(
            sa.text(
                "INSERT INTO journey_template_metadata (tag, values) "
                "VALUES (:tag, CAST(:values AS jsonb)) "
                "ON CONFLICT (tag) DO UPDATE SET values = EXCLUDED.values;"
            ).bindparams(tag=key, values=json.dumps(values))
        )


def downgrade() -> None:
    op.drop_table("journey_template_metadata")
