"""alter project.ingestion_id from varchar to jsonb list

Revision ID: 019f5b5cae53
Revises: 0440942b922c
Create Date: 2026-03-29 10:00:00.000000
"""

from typing import Sequence, Union

from alembic import op

revision: str = "019f5b5cae53"
down_revision: Union[str, Sequence[str], None] = "0440942b922c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop old btree index built for varchar column.
    op.drop_index("ix_project_ingestion_id", table_name="project")

    # Convert values while changing type:
    #   NULL             -> []
    #   "existing_id"    -> ["existing_id"]
    op.execute(
        """
        ALTER TABLE project
            ALTER COLUMN ingestion_id
            TYPE jsonb
            USING CASE
                WHEN ingestion_id IS NULL THEN '[]'::jsonb
                ELSE jsonb_build_array(ingestion_id)
            END
        """
    )


def downgrade() -> None:
    # Convert jsonb back to varchar (first array element if present).
    op.execute(
        """
        ALTER TABLE project
            ALTER COLUMN ingestion_id
            TYPE character varying
            USING CASE
                WHEN ingestion_id IS NULL OR jsonb_array_length(ingestion_id) = 0 THEN NULL
                ELSE ingestion_id ->> 0
            END
        """
    )

    # Restore original varchar index.
    op.create_index("ix_project_ingestion_id", "project", ["ingestion_id"], unique=False)
 